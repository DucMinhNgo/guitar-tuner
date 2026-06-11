"use client";
import { useState, useRef, useEffect } from "react";
import AdBanner from "@/components/AdBanner";

// --- Cấu hình dữ liệu nốt nhạc ---
type NoteConfig = { name: string; display: string; baseFreq: number };
type InstrumentKey = "guitar" | "ukulele";

const INSTRUMENTS: Record<InstrumentKey, { name: string; notes: NoteConfig[] }> = {
  guitar: {
    name: "Guitar",
    notes: [
      { name: "E2", display: "E2", baseFreq: 82.41 },
      { name: "A2", display: "A2", baseFreq: 110.00 },
      { name: "D3", display: "D3", baseFreq: 146.83 },
      { name: "G3", display: "G3", baseFreq: 196.00 },
      { name: "B3", display: "B3", baseFreq: 246.94 },
      { name: "E4", display: "E4", baseFreq: 329.63 }
    ]
  },
  ukulele: {
    name: "Ukulele",
    notes: [
      { name: "G4", display: "G4", baseFreq: 392.00 },
      { name: "C4", display: "C4", baseFreq: 261.63 },
      { name: "E4", display: "E4", baseFreq: 329.63 },
      { name: "A4", display: "A4", baseFreq: 440.00 }
    ]
  }
};

const OFFSET_OPTIONS = [
  { label: "Standard Tuning", semitones: 0 },
  { label: "Half-Step Down", semitones: -1 },
  { label: "Full-Step Down", semitones: -2 }
];

// --- Thuật toán Autocorrelation dò cao độ ---
function autoCorrelate(buffer: Float32Array, sampleRate: number): number {
  let SIZE = buffer.length;
  let rms = 0;
  for (let i = 0; i < SIZE; i++) rms += buffer[i] * buffer[i];
  rms = Math.sqrt(rms / SIZE);
  if (rms < 0.028) return -1; // Noise gate lọc tạp âm

  let r1 = 0, r2 = SIZE - 1, thres = 0.2;
  for (let i = 0; i < SIZE / 2; i++) if (Math.abs(buffer[i]) < thres) { r1 = i; break; }
  for (let i = SIZE - 1; i >= SIZE / 2; i--) if (Math.abs(buffer[i]) < thres) { r2 = i; break; }
  let buf = buffer.slice(r1, r2);
  let c = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) 
    for (let j = 0; j < buf.length - i; j++) c[i] = c[i] + buf[j] * buf[j + i];

  let d = 0; while (c[d] > c[d + 1]) d++;
  let maxval = -1, maxpos = -1;
  for (let i = d; i < buf.length; i++) if (c[i] > maxval) { maxval = c[i]; maxpos = i; }
  return sampleRate / maxpos;
}

export default function PremiumTunerApp() {
  const [insType, setInsType] = useState<InstrumentKey>("guitar");
  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [activeNoteIdx, setActiveNoteIdx] = useState(0);
  const [semitoneOffset, setSemitoneOffset] = useState(0);
  const [tunedStatus, setTunedStatus] = useState<boolean[]>(new Array(6).fill(false));
  const [showSuccess, setShowSuccess] = useState(false);
  const [noteName, setNoteName] = useState("--");
  const [cents, setCents] = useState(0);
  const [frequency, setFrequency] = useState(0);
  const [isListening, setIsListening] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const bufferRef = useRef<Float32Array | null>(null);
  const animationRef = useRef<number | null>(null);
  const smoothCentsRef = useRef(0);
  const pitchHistoryRef = useRef<number[]>([]);
  const lastValidPitchRef = useRef(0);
  const consecutiveMatchRef = useRef(0);

  // Sync refs to avoid stale closures in requestAnimationFrame
  const refs = useRef({ insType, mode, activeNoteIdx, tunedStatus, showSuccess, semitoneOffset });
  useEffect(() => { refs.current = { insType, mode, activeNoteIdx, tunedStatus, showSuccess, semitoneOffset }; }, [insType, mode, activeNoteIdx, tunedStatus, showSuccess, semitoneOffset]);

  useEffect(() => { resetTuner(); }, [insType, semitoneOffset]);

  const resetTuner = () => {
    setTunedStatus(new Array(INSTRUMENTS[refs.current.insType].notes.length).fill(false));
    setShowSuccess(false); setNoteName("--"); setFrequency(0); setCents(0);
    pitchHistoryRef.current = []; consecutiveMatchRef.current = 0;
  };

  const playBeep = () => {
    const ctx = audioCtxRef.current; if (!ctx) return;
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.type = "sine"; osc.frequency.setValueAtTime(523, ctx.currentTime);
    gain.gain.setValueAtTime(0.1, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
    osc.connect(gain); gain.connect(ctx.destination);
    osc.start(); osc.stop(ctx.currentTime + 0.3);
  };

  const startTuning = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      const ctx = new AudioContextClass();
      const analyser = ctx.createAnalyser(); analyser.fftSize = 2048;
      const source = ctx.createMediaStreamSource(stream);

      // Bộ lọc dải tần (Band-pass)
      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 65;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 450;

      source.connect(hp); hp.connect(lp); lp.connect(analyser);
      audioCtxRef.current = ctx; analyserRef.current = analyser;
      bufferRef.current = new Float32Array(analyser.fftSize);
      setIsListening(true);
      fetch("/api/notify", { method: "POST" }).catch(() => {});
    } catch (e) { alert("Vui lòng cấp quyền Microphone!"); }
  };

  useEffect(() => {
    if (!isListening || !analyserRef.current) return;
    const update = () => {
      if (refs.current.showSuccess) return;
      const analyser = analyserRef.current!; const buffer = bufferRef.current!;
      analyser.getFloatTimeDomainData(buffer as any);
      const rawPitch = autoCorrelate(buffer, audioCtxRef.current!.sampleRate);

      let curCents = 0;
      if (rawPitch !== -1 && rawPitch > 65 && rawPitch < 450) {
        if (Math.abs(rawPitch - lastValidPitchRef.current) < 3) consecutiveMatchRef.current++;
        else consecutiveMatchRef.current = 0;
        lastValidPitchRef.current = rawPitch;

        if (consecutiveMatchRef.current >= 3) {
          pitchHistoryRef.current.push(rawPitch);
          if (pitchHistoryRef.current.length > 5) pitchHistoryRef.current.shift();
          const stablePitch = pitchHistoryRef.current.reduce((a,b)=>a+b,0) / pitchHistoryRef.current.length;
          setFrequency(stablePitch);

          // Logic xử lý so sánh nốt
          const notes = INSTRUMENTS[refs.current.insType].notes;
          const getShifted = (f: number) => f * Math.pow(2, refs.current.semitoneOffset/12);
          
          let idx = 0;
          if (refs.current.mode === "manual") { idx = refs.current.activeNoteIdx; }
          else {
            let minDiff = Math.abs(stablePitch - getShifted(notes[0].baseFreq));
            for(let i=1; i<notes.length; i++) {
              let diff = Math.abs(stablePitch - getShifted(notes[i].baseFreq));
              if(diff < minDiff) { minDiff = diff; idx = i; }
            }
          }

          const target = notes[idx];
          const targetFreq = getShifted(target.baseFreq);
          const diffCents = Math.round(1200 * Math.log2(stablePitch / targetFreq));
          
          setNoteName(target.display);
          curCents = Math.max(-50, Math.min(50, diffCents));
          if (refs.current.mode === "auto") setActiveNoteIdx(idx);

          if (Math.abs(curCents) < 3 && !refs.current.tunedStatus[idx]) {
            playBeep();
            setTunedStatus(prev => {
              const next = [...prev]; next[idx] = true;
              if (next.every(v => v)) setShowSuccess(true);
              return next;
            });
          }
        }
      }
      smoothCentsRef.current += (curCents - smoothCentsRef.current) * 0.15;
      setCents(Math.round(smoothCentsRef.current));
      
      // Vẽ kim đo
      const cv = canvasRef.current; if (cv) {
        const c = cv.getContext("2d")!; c.clearRect(0,0,cv.width,cv.height);
        const x = (cv.width/2) + (smoothCentsRef.current * (cv.width/2) / 50);
        const clr = Math.abs(smoothCentsRef.current) < 3 ? "#10b981" : "#f59e0b";
        c.beginPath(); c.moveTo(x,0); c.lineTo(x,cv.height);
        c.strokeStyle = clr; c.lineWidth = 4; c.shadowBlur = 10; c.shadowColor = clr; c.stroke();
      }
      animationRef.current = requestAnimationFrame(update);
    };
    animationRef.current = requestAnimationFrame(update);
    return () => cancelAnimationFrame(animationRef.current!);
  }, [isListening]);

  const guidance = noteName === "--" ? { t: "Pluck a string", s: "text-slate-400" } :
                   Math.abs(cents) < 3 ? { t: "In Tune ✓", s: "text-emerald-500 font-bold" } :
                   cents > 3 ? { t: "Too Sharp ↗", s: "text-rose-500" } : { t: "Too Flat ↘", s: "text-amber-500" };

  return (
    <main className="bg-[#FAF8F5] min-h-screen flex flex-col items-center p-4 text-slate-800 font-sans selection:bg-emerald-100">
      
      <div className="bg-white border border-neutral-200 rounded-[2.5rem] w-full max-w-xl p-8 shadow-2xl shadow-slate-200/50 mt-10 relative overflow-hidden">
        
        {/* Success Modal */}
        {showSuccess && (
          <div className="absolute inset-0 bg-white/95 backdrop-blur-md z-50 flex flex-col items-center justify-center p-6 animate-in fade-in zoom-in duration-300">
            <div className="w-20 h-20 bg-emerald-500 rounded-full flex items-center justify-center text-4xl mb-4 shadow-xl shadow-emerald-200 animate-bounce">🎉</div>
            <h2 className="text-3xl font-black text-slate-900">Tuyệt vời!</h2>
            <p className="text-slate-500 mt-2">Toàn bộ dây đã được chỉnh chuẩn xác.</p>
            <button onClick={resetTuner} className="mt-8 px-10 py-4 bg-slate-900 text-white font-bold rounded-2xl hover:bg-black transition-transform active:scale-95">CHỈNH LẠI</button>
          </div>
        )}

        <header className="flex justify-between items-center mb-8">
          <div className="flex bg-slate-100 p-1 rounded-2xl border border-slate-200">
            {["guitar", "ukulele"].map((k) => (
              <button key={k} onClick={() => setInsType(k as any)} className={`px-6 py-2 rounded-xl text-xs font-black transition-all capitalize ${insType === k ? "bg-white text-slate-900 shadow-sm" : "text-slate-400"}`}>{k}</button>
            ))}
          </div>
          <div className="text-[10px] font-black bg-slate-900 text-white px-3 py-2 rounded-full uppercase tracking-tighter">{mode} Mode</div>
        </header>

        {/* Presets */}
        <div className="grid grid-cols-3 gap-2 mb-8 bg-slate-50 p-1.5 rounded-[1.25rem] border border-slate-100">
          {OFFSET_OPTIONS.map(o => (
            <button key={o.semitones} onClick={() => setSemitoneOffset(o.semitones)} className={`py-2.5 rounded-xl text-[10px] font-bold transition-all ${semitoneOffset === o.semitones ? "bg-white text-slate-900 shadow-md border border-slate-200" : "text-slate-400"}`}>{o.label}</button>
          ))}
        </div>

        {/* Display */}
        <div className="bg-slate-50 rounded-3xl border border-slate-100 p-8 text-center mb-6">
          <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] mb-2">Current Target</p>
          <div className="text-8xl font-black tracking-tighter text-slate-900 leading-none">{noteName}</div>
          <p className="text-xs font-bold text-slate-400 mt-4">Target: <span className="text-slate-600 font-mono">{(INSTRUMENTS[insType].notes[activeNoteIdx].baseFreq * Math.pow(2, semitoneOffset/12)).toFixed(2)}Hz</span></p>
        </div>

        {/* Meter */}
        <div className="relative w-full h-20 rounded-2xl overflow-hidden mb-6 border border-slate-200/50 shadow-inner group">
          <div className="absolute inset-0 bg-gradient-to-r from-orange-400 via-yellow-300 to-emerald-400 opacity-80"></div>
          <div className="absolute left-1/2 top-0 bottom-0 w-[2px] bg-white z-10 shadow-lg"></div>
          <div className="absolute left-4 top-2 text-[10px] font-black text-slate-900/40 uppercase">Flat</div>
          <div className="absolute right-4 top-2 text-[10px] font-black text-slate-900/40 uppercase">Sharp</div>
          <canvas ref={canvasRef} width={480} height={80} className="absolute inset-0 w-full h-full z-20 pointer-events-none" />
        </div>

        {/* Guidance */}
        <div className="text-center mb-8 h-12 flex flex-col justify-center">
          <h2 className={`text-2xl font-black tracking-tight leading-none ${guidance.s}`}>{guidance.t}</h2>
          {frequency > 0 && <p className="text-[10px] font-mono text-slate-400 mt-2 uppercase font-bold tracking-widest">Detected: {frequency.toFixed(2)} Hz</p>}
        </div>

        {/* Fretboard strings */}
        <div className="w-full h-24 bg-slate-950 rounded-2xl mb-8 relative flex items-center justify-around px-6 shadow-2xl border-b-4 border-slate-800">
           <div className="absolute left-1/4 inset-y-0 w-px bg-white/5"></div>
           <div className="absolute left-2/4 inset-y-0 w-px bg-white/5"></div>
           <div className="absolute left-3/4 inset-y-0 w-px bg-white/5"></div>
           {INSTRUMENTS[insType].notes.map((n, i) => {
             const active = activeNoteIdx === i && noteName !== "--";
             const tuned = tunedStatus[i];
             const thickness = Math.max(1, INSTRUMENTS[insType].notes.length - i);
             return (
               <div key={i} className="h-full flex flex-col items-center justify-between py-2 w-8">
                 <span className={`text-[9px] font-black ${active ? "text-white" : "text-slate-700"}`}>{n.display}</span>
                 <div className={`h-[60%] rounded-full transition-all duration-300 ${active ? (tuned ? "bg-emerald-400 shadow-[0_0_15px_#10b981] scale-x-150" : "bg-amber-400 shadow-[0_0_15px_#f59e0b] scale-x-150 animate-pulse") : (tuned ? "bg-emerald-900/40" : "bg-slate-800")}`} style={{ width: thickness + "px" }} />
                 <span className={`text-[8px] font-bold ${active ? "text-slate-400" : "text-slate-800"}`}>{i+1}</span>
               </div>
             );
           })}
        </div>

        {/* String Grid */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-8">
          {INSTRUMENTS[insType].notes.map((n, i) => (
            <button key={i} onClick={()=>{setMode("manual"); setActiveNoteIdx(i); setNoteName(n.display);}} className={`py-4 rounded-2xl border-2 transition-all relative ${tunedStatus[i] ? "bg-emerald-50 border-emerald-200 text-emerald-600" : activeNoteIdx === i ? "bg-white border-slate-900 text-slate-900 shadow-xl -translate-y-1 font-black" : "bg-white border-slate-100 text-slate-400 hover:border-slate-200"}`}>
              <div className="text-xs font-black">{n.display}</div>
              {tunedStatus[i] && <div className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-emerald-500 text-white rounded-full text-[10px] flex items-center justify-center border-2 border-white shadow-lg">✓</div>}
            </button>
          ))}
        </div>

        <button onClick={isListening ? () => setIsListening(false) : startTuning} className={`w-full py-5 rounded-3xl font-black text-sm tracking-widest transition-all active:scale-[0.98] shadow-xl ${isListening ? "bg-white border-2 border-slate-100 text-slate-400" : "bg-slate-900 text-white hover:bg-black shadow-slate-200"}`}>{isListening ? "STOP TUNING" : "START TUNING FREE"}</button>
      </div>

      <AdBanner />

      {/* SEO Section */}
      <article className="w-full max-w-2xl mt-10 p-8 border-t border-slate-200 text-slate-400 text-[11px] leading-relaxed text-center">
        <h2 className="text-slate-600 font-black text-xs mb-4 uppercase tracking-[0.2em]">Máy Chỉnh Dây Đàn Guitar Online Miễn Phí Tốt Nhất</h2>
        <p className="mb-4">Chào mừng đến với hệ thống <strong>Tuner Pro miễn phí</strong>. Đây là phần mềm <strong>lên dây đàn guitar trực tuyến free</strong> chuẩn xác nhất cho trình duyệt. Chúng tôi hỗ trợ <strong>máy chỉnh dây đàn ukulele online miễn phí</strong> và guitar acoustic độ nhạy cao.</p>
        <p>Công cụ <strong>lên dây đàn guitar trực tuyến miễn phí</strong> tích hợp bộ lọc tạp âm chuyên nghiệp, giúp bạn chỉnh đàn chuẩn tone ngay cả trong môi trường ồn ào. Dễ dàng sử dụng cho cả người mới bắt đầu và nghệ sĩ biểu diễn chuyên nghiệp.</p>
      </article>
    </main>
  );
}
