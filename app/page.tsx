"use client";

import { useState, useRef, useEffect } from "react";

const SEO_CONFIG = {
  title: "Tuner Pro - Máy Chỉnh Dây Đàn Guitar & Ukulele Online Chuẩn Xác",
  description: "Ứng dụng chỉnh dây đàn Guitar và Ukulele trực tuyến miễn phí. Tích hợp bộ lọc chống tạp âm 3 tầng, thuật toán ổn định dao động tần số độ chính xác cực cao."
};

type NoteConfig = { name: string; display: string; baseFreq: number };
type InstrumentKey = "guitar" | "ukulele";

const INSTRUMENTS: Record<InstrumentKey, { name: string; notes: NoteConfig[] }> = {
  guitar: {
    name: "Guitar",
    notes: [
      { name: "E2", display: "E", baseFreq: 82.41 },
      { name: "A2", display: "A", baseFreq: 110.00 },
      { name: "D3", display: "D", baseFreq: 146.83 },
      { name: "G3", display: "G", baseFreq: 196.00 },
      { name: "B3", display: "B", baseFreq: 246.94 },
      { name: "E4", display: "E", baseFreq: 329.63 }
    ]
  },
  ukulele: {
    name: "Ukulele",
    notes: [
      { name: "G4", display: "G", baseFreq: 392.00 },
      { name: "C4", display: "C", baseFreq: 261.63 },
      { name: "E4", display: "E", baseFreq: 329.63 },
      { name: "A4", display: "A", baseFreq: 440.00 }
    ]
  }
};

const OFFSET_OPTIONS = [
  { label: "-1 Cung", semitones: -2 },
  { label: "-0.5 Cung", semitones: -1 },
  { label: "Chuẩn", semitones: 0 },
  { label: "+0.5 Cung", semitones: 1 },
  { label: "+1 Cung", semitones: 2 }
];

function autoCorrelate(buffer: Float32Array, sampleRate: number): number {
  let SIZE = buffer.length;
  let rms = 0;
  for (let i = 0; i < SIZE; i++) {
    let val = buffer[i];
    rms += val * val;
  }
  rms = Math.sqrt(rms / SIZE);

  // TẦNG LỌC NHIỄU 2: Cổng nhiễu âm lượng động (Khử tạp âm nền)
  if (rms < 0.028) return -1; 

  let r1 = 0, r2 = SIZE - 1, thres = 0.2;
  for (let i = 0; i < SIZE / 2; i++) {
    if (Math.abs(buffer[i]) < thres) { r1 = i; break; }
  }
  for (let i = SIZE - 1; i >= SIZE / 2; i--) {
    if (Math.abs(buffer[i]) < thres) { r2 = i; break; }
  }
  buffer = buffer.slice(r1, r2);
  SIZE = buffer.length;

  let c = new Float32Array(SIZE);
  for (let i = 0; i < SIZE; i++) {
    for (let j = 0; j < SIZE - i; j++) {
      c[i] = c[i] + buffer[j] * buffer[j + i];
    }
  }

  let d = 0;
  while (c[d] > c[d + 1]) d++;
  let maxval = -1, maxpos = -1;
  for (let i = d; i < SIZE; i++) {
    if (c[i] > maxval) {
      maxval = c[i];
      maxpos = i;
    }
  }
  return sampleRate / maxpos;
}

export default function CompleteAdvancedTuner() {
  const [insType, setInsType] = useState<InstrumentKey>("guitar");
  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [activeNoteIdx, setActiveNoteIdx] = useState<number>(0);
  const [semitoneOffset, setSemitoneOffset] = useState<number>(0);
  
  const [tunedStatus, setTunedStatus] = useState<boolean[]>(new Array(6).fill(false));
  const [showSuccess, setShowSuccess] = useState<boolean>(false);

  const [noteName, setNoteName] = useState<string>("--");
  const [cents, setCents] = useState<number>(0);
  const [frequency, setFrequency] = useState<number>(0);
  const [isListening, setIsListening] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const bufferRef = useRef<Float32Array | null>(null);
  const animationRef = useRef<number | null>(null);
  const smoothCentsRef = useRef<number>(0);
  
  const pitchHistoryRef = useRef<number[]>([]);
  const lastValidPitchRef = useRef<number>(0);
  const consecutiveMatchCountRef = useRef<number>(0);

  const insTypeRef = useRef(insType);
  const modeRef = useRef(mode);
  const activeNoteIdxRef = useRef(activeNoteIdx);
  const tunedStatusRef = useRef(tunedStatus);
  const showSuccessRef = useRef(showSuccess);
  const semitoneOffsetRef = useRef(semitoneOffset);

  useEffect(() => { insTypeRef.current = insType; }, [insType]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { activeNoteIdxRef.current = activeNoteIdx; }, [activeNoteIdx]);
  useEffect(() => { tunedStatusRef.current = tunedStatus; }, [tunedStatus]);
  useEffect(() => { showSuccessRef.current = showSuccess; }, [showSuccess]);
  useEffect(() => { semitoneOffsetRef.current = semitoneOffset; }, [semitoneOffset]);

  useEffect(() => { resetTunerStatus(); }, [insType, semitoneOffset]);

  useEffect(() => {
    document.title = SEO_CONFIG.title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute("content", SEO_CONFIG.description);
  }, []);

  const resetTunerStatus = () => {
    setTunedStatus(new Array(INSTRUMENTS[insTypeRef.current].notes.length).fill(false));
    setShowSuccess(false);
    setNoteName("--");
    setFrequency(0);
    setCents(0);
    pitchHistoryRef.current = [];
    consecutiveMatchCountRef.current = 0;
  };

  const playSuccessSound = () => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(523.25, ctx.currentTime); 
    gainNode.gain.setValueAtTime(0.12, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gainNode);
    gainNode.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  };

  const startTuner = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioContextClass();
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      
      const source = audioCtx.createMediaStreamSource(stream);

      // TẦNG LỌC NHIỄU 1: Bộ lọc thông dải phần cứng (Cắt <65Hz và >460Hz)
      const highpassFilter = audioCtx.createBiquadFilter();
      highpassFilter.type = "highpass";
      highpassFilter.frequency.setValueAtTime(65, audioCtx.currentTime);

      const lowpassFilter = audioCtx.createBiquadFilter();
      lowpassFilter.type = "lowpass";
      lowpassFilter.frequency.setValueAtTime(460, audioCtx.currentTime);

      source.connect(highpassFilter);
      highpassFilter.connect(lowpassFilter);
      lowpassFilter.connect(analyser);

      audioCtxRef.current = audioCtx;
      analyserRef.current = analyser;
      bufferRef.current = new Float32Array(analyser.fftSize);
      
      setIsListening(true);

      // Gửi thông báo ẩn danh lên Server để bắn qua bot Telegram bảo mật
      fetch("/api/notify", { method: "POST" }).catch(() => {});

    } catch (err) {
      alert("Không thể kết nối mic. Vui lòng cấp quyền Microphone cho trang web!");
    }
  };

  const getTargetFrequency = (baseFreq: number) => {
    return baseFreq * Math.pow(2, semitoneOffsetRef.current / 12);
  };

  const processPitch = (freq: number) => {
    const currentNotes = INSTRUMENTS[insTypeRef.current].notes;
    
    if (modeRef.current === "manual") {
      const targetNote = currentNotes[activeNoteIdxRef.current];
      const targetFreq = getTargetFrequency(targetNote.baseFreq);
      let calculatedCents = Math.round(1200 * Math.log2(freq / targetFreq));
      return {
        name: targetNote.display,
        cents: Math.max(-50, Math.min(50, calculatedCents)),
        index: activeNoteIdxRef.current
      };
    }
    
    let closestIdx = 0;
    let minDiff = Math.abs(freq - getTargetFrequency(currentNotes[0].baseFreq));
    for (let i = 1; i < currentNotes.length; i++) {
      let diff = Math.abs(freq - getTargetFrequency(currentNotes[i].baseFreq));
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = i;
      }
    }
    const targetNote = currentNotes[closestIdx];
    const targetFreq = getTargetFrequency(targetNote.baseFreq);
    let calculatedCents = Math.round(1200 * Math.log2(freq / targetFreq));
    return {
      name: targetNote.display,
      cents: Math.max(-50, Math.min(50, calculatedCents)),
      index: closestIdx
    };
  };

  useEffect(() => {
    if (!isListening || !analyserRef.current || !bufferRef.current) return;

    const updateTuner = () => {
      if (showSuccessRef.current) return;

      const analyser = analyserRef.current!;
      const buffer = bufferRef.current!;
      
      analyser.getFloatTimeDomainData(buffer as any); 
      const rawPitch = autoCorrelate(buffer, audioCtxRef.current!.sampleRate);

      let currentCents = 0;

      if (rawPitch !== -1 && rawPitch > 65 && rawPitch < 460) {
        
        // TẦNG LỌC NHIỄU 3: Xác thực khung hình liên tục liên tiếp chống tạp âm tức thời
        if (Math.abs(rawPitch - lastValidPitchRef.current) < 3) {
          consecutiveMatchCountRef.current += 1;
        } else {
          consecutiveMatchCountRef.current = 0;
        }
        
        lastValidPitchRef.current = rawPitch;

        if (consecutiveMatchCountRef.current >= 3) {
          const history = pitchHistoryRef.current;
          history.push(rawPitch);
          if (history.length > 5) history.shift();
          
          const stablePitch = history.reduce((a, b) => a + b, 0) / history.length;
          setFrequency(stablePitch);
          
          const result = processPitch(stablePitch);
          setNoteName(result.name);
          currentCents = result.cents;
          
          if (modeRef.current === "auto") {
            setActiveNoteIdx(result.index);
          }

          if (Math.abs(result.cents) < 3) {
            if (!tunedStatusRef.current[result.index]) {
              playSuccessSound();
              setTunedStatus((prev) => {
                const updated = [...prev];
                updated[result.index] = true;
                if (updated.every((status) => status === true)) {
                  setShowSuccess(true);
                }
                return updated;
              });
            }
          }
        }
      }

      smoothCentsRef.current += (currentCents - smoothCentsRef.current) * 0.15;
      setCents(Math.round(smoothCentsRef.current));

      drawCanvas(smoothCentsRef.current);
      animationRef.current = requestAnimationFrame(updateTuner);
    };

    animationRef.current = requestAnimationFrame(updateTuner);
    return () => { if (animationRef.current) cancelAnimationFrame(animationRef.current); };
  }, [isListening]);

  const drawCanvas = (centsValue: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const r = 90;

    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 0.25);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.stroke();

    const angle = Math.PI * 1 + (centsValue * (Math.PI * 0.4)) / 50;
    const color = Math.abs(centsValue) < 3 ? "#10b981" : "#f59e0b";

    const targetX = cx + Math.cos(angle) * r;
    const targetY = cy + Math.sin(angle) * r;

    ctx.beginPath();
    ctx.arc(targetX, targetY, 9, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.shadowBlur = 20;
    ctx.shadowColor = color;
    ctx.fill();
    ctx.shadowBlur = 0;
  };

  const getStringGuidance = () => {
    if (noteName === "--") return { text: "Hãy gảy thử một dây đàn", style: "text-slate-500" };
    if (Math.abs(cents) < 3) return { text: "Chuẩn xác! ✓ Chuẩn", style: "text-emerald-400 font-bold animate-pulse" };
    if (cents > 3) return { text: "Quá Căng ↗ (Hãy xả trùng dây xuống)", style: "text-rose-400 font-semibold" };
    return { text: "Quá Chùng ↘ (Hãy vặn căng dây lên)", style: "text-amber-400 font-semibold" };
  };

  const guidance = getStringGuidance();

  return (
    <main className="bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 min-h-screen flex flex-col items-center justify-center p-4 text-white font-sans relative">
      
      <h1 className="sr-only">Tuner Pro - Máy chỉnh dây đàn guitar online chất lượng cao chống nhiễu</h1>

      <div className="bg-slate-900/60 backdrop-blur-2xl p-6 rounded-3xl border border-slate-800/80 w-full max-w-sm text-center shadow-2xl relative overflow-hidden">
        
        {/* POPUP THÀNH CÔNG */}
        {showSuccess && (
          <div className="absolute inset-0 bg-slate-950/95 z-50 flex flex-col items-center justify-center p-6 animate-fade-in">
            <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full flex items-center justify-center text-3xl mb-4 shadow-[0_0_30px_rgba(16,185,129,0.4)] animate-bounce">
              🎉
            </div>
            <h2 className="text-2xl font-black text-emerald-400 tracking-tight">Tuyệt Vời!</h2>
            <p className="text-sm text-slate-400 mt-2 px-4">
              Đã chỉnh chuẩn toàn bộ {INSTRUMENTS[insType].notes.length} dây của đàn {INSTRUMENTS[insType].name}!
            </p>
            <button
              onClick={resetTunerStatus}
              className="mt-8 px-6 py-2.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-xl text-sm tracking-wide shadow-lg shadow-emerald-500/20 transition-all hover:scale-105 active:scale-95"
            >
              CHỈNH LẠI TỪ ĐẦU
            </button>
          </div>
        )}

        {/* CHỌN NHẠC CỤ */}
        <div className="flex bg-slate-950/80 p-1 rounded-xl border border-slate-800 mb-4">
          {(Object.keys(INSTRUMENTS) as InstrumentKey[]).map((key) => (
            <button
              key={key}
              onClick={() => setInsType(key)}
              className={`flex-1 py-2 text-sm font-bold rounded-lg transition-all capitalize ${
                insType === key ? "bg-slate-800 text-emerald-400 border border-slate-700 shadow-sm" : "text-slate-500 hover:text-slate-300"
              }`}
            >
              {INSTRUMENTS[key].name}
            </button>
          ))}
        </div>

        {/* TÙY CHỌN DỊCH CUNG */}
        <div className="mb-4 text-left">
          <span className="text-[10px] font-bold tracking-wider text-slate-500 uppercase block mb-1.5 px-1">
            Tone Mục Tiêu:
          </span>
          <div className="grid grid-cols-5 gap-1 bg-slate-950/40 p-1 rounded-xl border border-slate-800/60">
            {OFFSET_OPTIONS.map((opt) => (
              <button
                key={opt.semitones}
                onClick={() => setSemitoneOffset(opt.semitones)}
                className={`py-1.5 rounded-lg text-[9px] font-black transition-all ${
                  semitoneOffset === opt.semitones
                    ? "bg-emerald-500 text-slate-950 shadow-md font-black"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-800/30"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* CHỌN CHẾ ĐỘ CHỈNH */}
        <div className="flex items-center justify-between mb-2 px-1">
          <span className="text-xs font-semibold tracking-wider text-slate-400 uppercase">Chế độ:</span>
          <div className="flex bg-slate-950/50 rounded-lg p-0.5 border border-slate-800/60 text-[10px]">
            <button
              onClick={() => setMode("auto")}
              className={`px-2.5 py-1.5 font-bold rounded-md transition-all ${mode === "auto" ? "bg-emerald-500 text-slate-950 shadow" : "text-slate-400"}`}
            >
              Tự Động
            </button>
            <button
              onClick={() => setMode("manual")}
              className={`px-2.5 py-1.5 font-bold rounded-md transition-all ${mode === "manual" ? "bg-emerald-500 text-slate-950 shadow" : "text-slate-400"}`}
            >
              Thủ Công
            </button>
          </div>
        </div>

        {/* ĐỒ HỌA KIM ĐO */}
        <div className="relative w-48 h-48 mx-auto flex items-center justify-center">
          <canvas ref={canvasRef} width={192} height={192} className="absolute inset-0 w-full h-full" />
          <div className="text-center z-10">
            <span className={`text-5xl font-black tracking-tighter transition-all duration-200 ${
              noteName === "--" ? "text-slate-700" : Math.abs(cents) < 3 ? "text-emerald-400 drop-shadow-[0_0_20px_rgba(16,185,129,0.5)]" : "text-amber-500"
            }`}>
              {noteName}
            </span>
            <p className="text-[11px] font-mono text-slate-500 mt-0.5 tracking-wide">{cents} cents</p>
          </div>
        </div>

        {/* HỘP HIỂN THỊ HƯỚNG DẪN TĂNG / GIẢM DÂY */}
        <div className="mb-2 min-h-[32px] flex items-center justify-center">
          <div className={`text-[11px] px-4 py-1 rounded-full bg-slate-950/40 border border-slate-800/50 ${guidance.style}`}>
            {guidance.text}
          </div>
        </div>

        {/* SƠ ĐỒ CẦN ĐÀN ĐỘNG VÀ DÂY PHÁT SÁNG */}
        <div className="w-full h-24 bg-gradient-to-r from-slate-950 to-slate-900 rounded-2xl border border-slate-800/80 my-4 relative flex items-center justify-around px-4 overflow-hidden shadow-inner">
          <div className="absolute left-1/4 top-0 bottom-0 w-[1px] bg-slate-800/60"></div>
          <div className="absolute left-2/4 top-0 bottom-0 w-[1px] bg-slate-800/60"></div>
          <div className="absolute left-3/4 top-0 bottom-0 w-[1px] bg-slate-800/60"></div>

          {INSTRUMENTS[insType].notes.map((note, index) => {
            const isNoteActive = activeNoteIdx === index && noteName !== "--";
            const isNoteTuned = tunedStatus[index];
            const totalNotes = INSTRUMENTS[insType].notes.length;
            const thickness = Math.max(1, totalNotes - index);

            let stringColor = "bg-slate-700";
            if (isNoteActive) {
              stringColor = isNoteTuned
                ? "bg-emerald-400 shadow-[0_0_15px_#10b981] scale-x-150"
                : "bg-amber-400 shadow-[0_0_15px_#f59e0b] scale-x-150 animate-pulse";
            } else if (isNoteTuned) {
              stringColor = "bg-emerald-600/40";
            }

            return (
              <div key={index} className="h-full flex flex-col items-center justify-between relative w-6">
                <span className={`text-[9px] font-bold ${isNoteActive ? "text-white" : "text-slate-600"}`}>
                  {note.display}
                </span>
                <div
                  className={`h-[65%] rounded-full transition-all duration-200 ${stringColor}`}
                  style={{ width: `${thickness}px` }}
                />
                <span className={`text-[8px] ${isNoteActive ? "text-slate-300 font-bold" : "text-slate-600"}`}>
                  {index + 1}
                </span>
              </div>
            );
          })}
        </div>

        <div className="text-[10px] font-mono text-slate-500 mb-4 bg-slate-950/30 py-1 rounded-lg border border-slate-800/40 inline-block px-3">
          Hz: <span className="text-emerald-500 font-bold">{frequency.toFixed(1)}</span>
        </div>

        {/* SƠ ĐỒ NÚT BẤM CHỌN DÂY ĐÀN */}
        <div className="mb-5">
          <div className="flex justify-between items-center mb-2.5 px-1">
            <p className="text-[11px] font-medium text-slate-500 tracking-wide">
              {mode === "auto" ? "🤖 Tự động bắt dây" : "👉 Chọn dây cần chỉnh"}
            </p>
            {tunedStatus.some(s => s) && (
              <button onClick={resetTunerStatus} className="text-[9px] text-slate-500 hover:text-rose-400 transition-colors underline uppercase tracking-wider">
                Xóa điểm
              </button>
            )}
          </div>
          
          <div className="flex justify-center gap-1.5 flex-wrap">
            {INSTRUMENTS[insType].notes.map((note, index) => {
              const isNoteTuned = tunedStatus[index];
              const isNoteActive = activeNoteIdx === index;

              return (
                <button
                  key={index}
                  disabled={mode === "auto"}
                  onClick={() => {
                    setActiveNoteIdx(index);
                    setNoteName(note.display);
                  }}
                  className={`w-9 h-9 rounded-full flex flex-col items-center justify-center font-bold text-xs border relative transition-all duration-300 ${
                    isNoteTuned
                      ? "bg-emerald-500/20 text-emerald-400 border-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.2)]"
                      : isNoteActive
                        ? "bg-amber-500/20 text-amber-500 border-amber-500 scale-110 font-black"
                        : "bg-slate-950/40 text-slate-400 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <span>{note.display}</span>
                  <span className="text-[7px] opacity-40 font-normal">{index + 1}</span>

                  {/* DẤU TICK ✓ */}
                  {isNoteTuned && (
                    <span className="absolute -top-0.5 -right-0.5 w-3.5 h-3.5 bg-emerald-500 text-slate-950 rounded-full text-[8px] flex items-center justify-center font-black shadow border border-slate-900 animate-scale-up">
                      ✓
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* ĐIỀU KHIỂN MICROPHONE */}
        {!isListening ? (
          <button
            onClick={startTuner}
            className="w-full py-3 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black rounded-xl transition-all duration-300 shadow-xl shadow-emerald-500/10 text-xs tracking-wider"
          >
            KÍCH HOẠT MICROPHONE
          </button>
        ) : (
          <div className="w-full py-2.5 text-[11px] tracking-widest text-emerald-400 font-bold bg-emerald-950/20 border border-emerald-800/30 rounded-xl animate-pulse">
            🎤 ĐANG NGHE TẦN SỐ...
          </div>
        )}
      </div>
    </main>
  );
}
