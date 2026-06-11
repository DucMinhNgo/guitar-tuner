"use client";

import { useState, useRef, useEffect } from "react";

type NoteConfig = { name: string; display: string; freq: number };
type InstrumentKey = "guitar" | "ukulele";

const INSTRUMENTS: Record<InstrumentKey, { name: string; notes: NoteConfig[] }> = {
  guitar: {
    name: "Guitar",
    notes: [
      { name: "E2", display: "E", freq: 82.41 },
      { name: "A2", display: "A", freq: 110.00 },
      { name: "D3", display: "D", freq: 146.83 },
      { name: "G3", display: "G", freq: 196.00 },
      { name: "B3", display: "B", freq: 246.94 },
      { name: "E4", display: "E", freq: 329.63 }
    ]
  },
  ukulele: {
    name: "Ukulele",
    notes: [
      { name: "G4", display: "G", freq: 392.00 },
      { name: "C4", display: "C", freq: 261.63 },
      { name: "E4", display: "E", freq: 329.63 },
      { name: "A4", display: "A", freq: 440.00 }
    ]
  }
};

function autoCorrelate(buffer: Float32Array, sampleRate: number): number {
  let SIZE = buffer.length;
  let rms = 0;
  for (let i = 0; i < SIZE; i++) {
    let val = buffer[i];
    rms += val * val;
  }
  rms = Math.sqrt(rms / SIZE);
  if (rms < 0.01) return -1;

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

export default function AdvancedTuner() {
  const [insType, setInsType] = useState<InstrumentKey>("guitar");
  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [activeNoteIdx, setActiveNoteIdx] = useState<number>(0);
  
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

  const insTypeRef = useRef(insType);
  const modeRef = useRef(mode);
  const activeNoteIdxRef = useRef(activeNoteIdx);
  const tunedStatusRef = useRef(tunedStatus);
  const showSuccessRef = useRef(showSuccess);

  useEffect(() => { insTypeRef.current = insType; }, [insType]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { activeNoteIdxRef.current = activeNoteIdx; }, [activeNoteIdx]);
  useEffect(() => { tunedStatusRef.current = tunedStatus; }, [tunedStatus]);
  useEffect(() => { showSuccessRef.current = showSuccess; }, [showSuccess]);

  useEffect(() => { resetTunerStatus(); }, [insType]);

  const resetTunerStatus = () => {
    setTunedStatus(new Array(INSTRUMENTS[insTypeRef.current].notes.length).fill(false));
    setShowSuccess(false);
    setNoteName("--");
    setFrequency(0);
    setCents(0);
  };

  // Hàm tự tổng hợp âm thanh "Bính" ngọt ngào khi lên dây chuẩn
  const playSuccessSound = () => {
    const ctx = audioCtxRef.current;
    if (!ctx) return;

    const osc = ctx.createOscillator();
    const gainNode = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(523.25, ctx.currentTime); // Tần số nốt C5 nghe rất thanh thoát
    
    // Tạo hiệu ứng âm thanh nhỏ dần (Fade out)
    gainNode.gain.setValueAtTime(0.2, ctx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);

    osc.connect(gainNode);
    gainNode.connect(ctx.destination);

    osc.start();
    osc.stop(ctx.currentTime + 0.4);
  };

  const startTuner = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const audioCtx = new AudioContextClass();
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      
      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      audioCtxRef.current = audioCtx;
      analyserRef.current = analyser;
      bufferRef.current = new Float32Array(analyser.fftSize);
      
      setIsListening(true);
    } catch (err) {
      alert("Không thể kết nối mic. Vui lòng cấp quyền truy cập microphone!");
    }
  };

  const processPitch = (freq: number) => {
    const currentNotes = INSTRUMENTS[insTypeRef.current].notes;
    
    if (modeRef.current === "manual") {
      const targetNote = currentNotes[activeNoteIdxRef.current];
      let calculatedCents = Math.round(1200 * Math.log2(freq / targetNote.freq));
      return {
        name: targetNote.display,
        cents: Math.max(-50, Math.min(50, calculatedCents)),
        index: activeNoteIdxRef.current
      };
    }
    
    let closestIdx = 0;
    let minDiff = Math.abs(freq - currentNotes[0].freq);
    for (let i = 1; i < currentNotes.length; i++) {
      let diff = Math.abs(freq - currentNotes[i].freq);
      if (diff < minDiff) {
        minDiff = diff;
        closestIdx = i;
      }
    }
    const targetNote = currentNotes[closestIdx];
    let calculatedCents = Math.round(1200 * Math.log2(freq / targetNote.freq));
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
      const pitch = autoCorrelate(buffer, audioCtxRef.current!.sampleRate);

      let currentCents = 0;

      if (pitch !== -1 && pitch > 50 && pitch < 500) {
        setFrequency(pitch);
        const result = processPitch(pitch);
        
        setNoteName(result.name);
        currentCents = result.cents;
        
        if (modeRef.current === "auto") {
          setActiveNoteIdx(result.index);
        }

        // KHI ĐÚNG TẦN SỐ (< 3 CENTS)
        if (Math.abs(result.cents) < 3) {
          if (!tunedStatusRef.current[result.index]) {
            // 1. Phát âm thanh báo thành công ngay lập tức
            playSuccessSound();

            // 2. Cập nhật mảng tick xanh OK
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
    const r = 100;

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

  // Hàm helper tính toán chuỗi chỉ dẫn Tăng / Giảm dây dựa trên cents
  const getStringGuidance = () => {
    if (noteName === "--") return { text: "Hãy gảy thử một dây", style: "text-slate-500" };
    if (Math.abs(cents) < 3) return { text: "Chuẩn! ✓ Perfect", style: "text-emerald-400 font-bold animate-pulse" };
    if (cents > 3) return { text: "Quá Căng ↗ (Hãy xả/giảm dây xuống)", style: "text-rose-400 font-semibold" };
    return { text: "Quá Chùng ↘ (Hãy vặn/tăng dây lên)", style: "text-amber-400 font-semibold" };
  };

  const guidance = getStringGuidance();

  return (
    <main className="bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 min-h-screen flex flex-col items-center justify-center p-4 text-white font-sans relative">
      
      <div className="bg-slate-900/60 backdrop-blur-2xl p-6 rounded-3xl border border-slate-800/80 w-full max-w-sm text-center shadow-2xl relative overflow-hidden">
        
        {/* POPUP THÀNH CÔNG */}
        {showSuccess && (
          <div className="absolute inset-0 bg-slate-950/95 z-50 flex flex-col items-center justify-center p-6 animate-fade-in">
            <div className="w-16 h-16 bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 rounded-full flex items-center justify-center text-3xl mb-4 shadow-[0_0_30px_rgba(16,185,129,0.4)] animate-bounce">
              🎉
            </div>
            <h2 className="text-2xl font-black text-emerald-400 tracking-tight">Tuyệt Vời!</h2>
            <p className="text-sm text-slate-400 mt-2 px-4">
              Đã chỉnh chuẩn chính xác toàn bộ {INSTRUMENTS[insType].notes.length} dây của đàn {INSTRUMENTS[insType].name}!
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
        <div className="flex bg-slate-950/80 p-1 rounded-xl border border-slate-800 mb-6">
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

        {/* CHỌN CHẾ ĐỘ CHỈNH */}
        <div className="flex items-center justify-between mb-4 px-1">
          <span className="text-sm font-semibold tracking-wider text-slate-400 uppercase">Chế độ:</span>
          <div className="flex bg-slate-950/50 rounded-lg p-0.5 border border-slate-800/60 text-xs">
            <button
              onClick={() => setMode("auto")}
              className={`px-3 py-1.5 font-bold rounded-md transition-all ${mode === "auto" ? "bg-emerald-500 text-slate-950 shadow" : "text-slate-400"}`}
            >
              Tự Động
            </button>
            <button
              onClick={() => setMode("manual")}
              className={`px-3 py-1.5 font-bold rounded-md transition-all ${mode === "manual" ? "bg-emerald-500 text-slate-950 shadow" : "text-slate-400"}`}
            >
              Thủ Công
            </button>
          </div>
        </div>

        {/* ĐỒ HỌA KIM ĐO */}
        <div className="relative w-56 h-56 mx-auto flex items-center justify-center mb-2">
          <canvas ref={canvasRef} width={220} height={220} className="absolute inset-0 w-full h-full" />
          <div className="text-center z-10">
            <span className={`text-6xl font-black tracking-tighter transition-all duration-200 ${
              noteName === "--" ? "text-slate-700" : Math.abs(cents) < 3 ? "text-emerald-400 drop-shadow-[0_0_20px_rgba(16,185,129,0.5)]" : "text-amber-500"
            }`}>
              {noteName}
            </span>
            <p className="text-xs font-mono text-slate-500 mt-1 tracking-wide">{cents} cents</p>
          </div>
        </div>

        {/* HỘP HIỂN THỊ TĂNG / GIẢM DÂY THEO THỜI GIAN THỰC */}
        <div className="mb-4 min-h-[36px] flex items-center justify-center">
          <div className={`text-xs px-4 py-1.5 rounded-full bg-slate-950/40 border border-slate-800/50 ${guidance.style}`}>
            {guidance.text}
          </div>
        </div>

        <div className="text-[11px] font-mono text-slate-500 mb-6 bg-slate-950/30 py-1.5 rounded-lg border border-slate-800/40 inline-block px-4">
          Hz: <span className="text-emerald-500 font-bold">{frequency.toFixed(1)}</span>
        </div>

        {/* SƠ ĐỒ CÁC DÂY ĐÀN KÈM ICON TICK ✓ */}
        <div className="mb-6">
          <div className="flex justify-between items-center mb-3 px-1">
            <p className="text-xs font-medium text-slate-500 tracking-wide">
              {mode === "auto" ? "🤖 Tự động bắt dây" : "👉 Chọn dây cần chỉnh"}
            </p>
            {tunedStatus.some(s => s) && (
              <button onClick={resetTunerStatus} className="text-[10px] text-slate-500 hover:text-rose-400 transition-colors underline uppercase tracking-wider">
                Xóa điểm
              </button>
            )}
          </div>
          
          <div className="flex justify-center gap-2 flex-wrap">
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
                  className={`w-10 h-10 rounded-full flex flex-col items-center justify-center font-bold text-xs border relative transition-all duration-300 ${
                    isNoteTuned
                      ? "bg-emerald-500/20 text-emerald-400 border-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.2)]"
                      : isNoteActive
                        ? "bg-amber-500/20 text-amber-500 border-amber-500 scale-110 font-black"
                        : "bg-slate-950/40 text-slate-400 border-slate-800 hover:border-slate-700"
                  }`}
                >
                  <span>{note.display}</span>
                  <span className="text-[8px] opacity-40 font-normal">{index + 1}</span>

                  {/* DẤU TICK XANH KHI ĐÃ ĐÚNG DÂY */}
                  {isNoteTuned && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 bg-emerald-500 text-slate-950 rounded-full text-[9px] flex items-center justify-center font-black shadow-md border border-slate-900 animate-scale-up">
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
            className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black rounded-xl transition-all duration-300 shadow-xl shadow-emerald-500/10"
          >
            KÍCH HOẠT MICROPHONE
          </button>
        ) : (
          <div className="w-full py-3 text-xs tracking-widest text-emerald-400 font-bold bg-emerald-950/20 border border-emerald-800/30 rounded-xl animate-pulse">
            🎤 ĐANG NGHE TẦN SỐ...
          </div>
        )}
      </div>
    </main>
  );
}