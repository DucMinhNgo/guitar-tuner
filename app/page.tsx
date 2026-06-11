"use client";

import { useState, useRef, useEffect } from "react";

// 1. Định nghĩa cấu hình tần số chuẩn cho từng nhạc cụ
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

// Thuật toán Autocorrelation trích xuất tần số từ mảng âm thanh
function autoCorrelate(buffer: Float32Array, sampleRate: number): number {
  let SIZE = buffer.length;
  let rms = 0;
  for (let i = 0; i < SIZE; i++) {
    let val = buffer[i];
    rms += val * val;
  }
  rms = Math.sqrt(rms / SIZE);
  if (rms < 0.01) return -1; // Âm thanh quá nhỏ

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
  // Các State quản lý cấu hình hiển thị UI
  const [insType, setInsType] = useState<InstrumentKey>("guitar");
  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [activeNoteIdx, setActiveNoteIdx] = useState<number>(0); // Dây đàn đang được chọn/phát hiện
  
  const [noteName, setNoteName] = useState<string>("--");
  const [cents, setCents] = useState<number>(0);
  const [frequency, setFrequency] = useState<number>(0);
  const [isListening, setIsListening] = useState<boolean>(false);

  // Các Ref để truyền dữ liệu thời gian thực vào vòng lặp đồ họa không bị trễ
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const bufferRef = useRef<Float32Array | null>(null);
  const animationRef = useRef<number | null>(null);
  const smoothCentsRef = useRef<number>(0);

  // Các Ref đồng bộ trạng thái UI cho vòng lặp update
  const insTypeRef = useRef(insType);
  const modeRef = useRef(mode);
  const activeNoteIdxRef = useRef(activeNoteIdx);

  // Cập nhật Ref liên tục mỗi khi State thay đổi
  useEffect(() => { insTypeRef.current = insType; }, [insType]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { activeNoteIdxRef.current = activeNoteIdx; }, [activeNoteIdx]);

  // Kích hoạt Microphone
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
      alert("Không thể kết nối mic. Vui lòng kiểm tra quyền truy cập microphone!");
    }
  };

  // Logic xử lý cao độ chính
  const processPitch = (freq: number) => {
    const currentNotes = INSTRUMENTS[insTypeRef.current].notes;
    
    // TRƯỜNG HỢP 1: Chế độ THỦ CÔNG (Manual) -> Chỉ so sánh với duy nhất 1 dây được chọn
    if (modeRef.current === "manual") {
      const targetNote = currentNotes[activeNoteIdxRef.current];
      let calculatedCents = Math.round(1200 * Math.log2(freq / targetNote.freq));
      return {
        name: targetNote.display,
        cents: Math.max(-50, Math.min(50, calculatedCents)),
        index: activeNoteIdxRef.current
      };
    }
    
    // TRƯỜNG HỢP 2: Chế độ TỰ ĐỘNG (Auto) -> Tìm dây có tần số gần nhất trong danh sách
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

  // Vòng lặp xử lý Audio và render Canvas
  useEffect(() => {
    if (!isListening || !analyserRef.current || !bufferRef.current) return;

    const updateTuner = () => {
      const analyser = analyserRef.current!;
      const buffer = bufferRef.current!;
      
      analyser.getFloatTimeDomainData(buffer);
      const pitch = autoCorrelate(buffer, audioCtxRef.current!.sampleRate);

      let currentCents = 0;

      if (pitch !== -1 && pitch > 50 && pitch < 500) {
        setFrequency(pitch);
        const result = processPitch(pitch);
        
        setNoteName(result.name);
        currentCents = result.cents;
        
        // Nếu ở chế độ Auto, tự động làm sáng dây đàn tương ứng trên UI
        if (modeRef.current === "auto") {
          setActiveNoteIdx(result.index);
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

  // Vẽ kim đo Neon lên Canvas
  const drawCanvas = (centsValue: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const r = 100;

    // Cung nền
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 0.25);
    ctx.strokeStyle = "#1e293b";
    ctx.lineWidth = 8;
    ctx.lineCap = "round";
    ctx.stroke();

    // Tính góc kim quay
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

  return (
    <main className="bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 min-h-screen flex flex-col items-center justify-center p-4 text-white font-sans selection:bg-emerald-500/30">
      <div className="bg-slate-900/60 backdrop-blur-2xl p-6 rounded-3xl border border-slate-800/80 w-full max-w-sm text-center shadow-2xl transition-all duration-300">
        
        {/* 1. THANH CHỌN NHẠC CỤ (Guitar / Ukulele) */}
        <div className="flex bg-slate-950/80 p-1 rounded-xl border border-slate-800 mb-6">
          {(Object.keys(INSTRUMENTS) as InstrumentKey[]).map((key) => (
            <button
              key={key}
              onClick={() => {
                setInsType(key);
                setActiveNoteIdx(0);
                setNoteName("--");
              }}
              className={`flex-1 py-2 text-sm font-bold rounded-lg transition-all duration-300 capitalize ${
                insType === key ? "bg-slate-800 text-emerald-400 border border-slate-700 shadow-sm" : "text-slate-500 hover:text-slate-300"
              }`}
            >
              {INSTRUMENTS[key].name}
            </button>
          ))}
        </div>

        {/* 2. THANH CHỌN CHẾ ĐỘ (Auto / Manual) */}
        <div className="flex items-center justify-between mb-6 px-1">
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

        {/* 3. KHU VỰC ĐỒ HỌA CANVAS KIM ĐO */}
        <div className="relative w-60 h-60 mx-auto flex items-center justify-center mb-4">
          <canvas ref={canvasRef} width={240} height={240} className="absolute inset-0 w-full h-full" />
          <div className="text-center z-10">
            <span className={`text-6xl font-black tracking-tighter transition-all duration-200 ${
              noteName === "--" ? "text-slate-700" : Math.abs(cents) < 3 ? "text-emerald-400 drop-shadow-[0_0_20px_rgba(16,185,129,0.5)]" : "text-amber-500"
            }`}>
              {noteName}
            </span>
            <p className="text-xs font-mono text-slate-500 mt-2 tracking-wide">{cents} cents</p>
          </div>
        </div>

        <div className="text-xs font-mono text-slate-500 mb-6 bg-slate-950/30 py-1.5 rounded-lg border border-slate-800/40 inline-block px-4">
          Hz: <span className="text-emerald-500 font-bold">{frequency.toFixed(1)}</span>
        </div>

        {/* 4. SƠ ĐỒ CÁC DÂY ĐÀN (String Picker) */}
        <div className="mb-8">
          <p className="text-xs font-medium text-slate-500 mb-3 tracking-wide">
            {mode === "auto" ? "🤖 Hệ thống tự bắt dây" : "👉 Chọn dây muốn chỉnh"}
          </p>
          <div className="flex justify-center gap-2 flex-wrap">
            {INSTRUMENTS[insType].notes.map((note, index) => (
              <button
                key={index}
                disabled={mode === "auto"} // Khóa nút bấm nếu đang ở chế độ Auto
                onClick={() => {
                  setActiveNoteIdx(index);
                  setNoteName(note.display);
                }}
                className={`w-10 h-10 rounded-full flex flex-col items-center justify-center font-bold text-xs border transition-all duration-300 ${
                  activeNoteIdx === index
                    ? Math.abs(cents) < 3 && noteName !== "--"
                      ? "bg-emerald-500/20 text-emerald-400 border-emerald-400 shadow-[0_0_15px_rgba(52,211,153,0.3)] font-black scale-110"
                      : "bg-amber-500/20 text-amber-500 border-amber-500 font-black scale-110"
                    : "bg-slate-950/40 text-slate-400 border-slate-800 hover:border-slate-700 disabled:hover:border-slate-800"
                }`}
              >
                <span>{note.display}</span>
                <span className="text-[9px] opacity-40 font-normal">{index + 1}</span>
              </button>
            ))}
          </div>
        </div>

        {/* 5. NÚT ĐIỀU KHIỂN MICROPHONE */}
        {!isListening ? (
          <button
            onClick={startTuner}
            className="w-full py-3.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black rounded-xl transition-all duration-300 shadow-xl shadow-emerald-500/10 hover:scale-[1.02] active:scale-[0.98]"
          >
            KÍCH HOẠT MICROPHONE
          </button>
        ) : (
          <div className="w-full py-3 text-xs tracking-widest text-emerald-400 font-bold bg-emerald-950/20 border border-emerald-800/30 rounded-xl animate-pulse">
            🎤 ĐANG LẮNG NGHE TẦN SỐ...
          </div>
        )}
      </div>
    </main>
  );
}