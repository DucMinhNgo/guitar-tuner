"use client";

import { useState, useRef, useEffect } from "react";
import AdBanner from "@/components/AdBanner";

// =========================================================
// BỘ TỪ ĐIỂN ĐA NGÔN NGỮ (VIỆT / ANH) - TỐI ƯU TỪ KHÓA SEO
// =========================================================
const TRANSLATIONS = {
  vi: {
    title: "Tuner Pro - Máy Chỉnh Dây Đàn Guitar Online Miễn Phí Chuẩn Xác Nhất",
    description: "Phần mềm lên dây đàn guitar free trực tuyến không cần tải ứng dụng. Công cụ chỉnh dây đàn guitar, ukulele chuẩn xác nhất tích hợp công nghệ chống tạp âm thông minh.",
    autoMode: "🤖 Chế độ Tự Động",
    manualMode: "👉 Chế độ Thủ Công",
    currentTarget: "Mục Tiêu Hiện Tại",
    targetFreq: "Tần Số Mục Tiêu",
    flat: "Trầm",
    sharp: "Cao",
    detected: "Nhận diện",
    startBtn: "START TUNING FREE (MIỄN PHÍ)",
    listeningState: "🎤 Đang tự động nhận diện dây...",
    stopBtn: "Dừng",
    successTitle: "Hoàn Thành Hoàn Hảo!",
    successDesc: "Đã lên dây đàn thành công toàn bộ các dây nhạc cụ!",
    resetBtn: "CHỈNH LẠI TỪ ĐẦU",
    clearBtn: "Xóa Điểm Tích",
    guidancePluck: "Gảy dây đàn bất kỳ để bắt đầu",
    guidancePerfect: "Chuẩn xác! ✓ Chuẩn Tone",
    guidanceSharp: "Quá Căng ↗ (Hãy xả trùng dây)",
    guidanceFlat: "Quá Chùng ↘ (Hãy vặn căng dây)",
    seoHead: "Về phần mềm máy chỉnh dây đàn Guitar Online miễn phí chuẩn xác nhất",
    seoP1: "Chào mừng bạn đến với Tuner Pro - nền tảng hỗ trợ máy chỉnh dây đàn guitar online miễn phí chất lượng cao trực tiếp trên trình duyệt máy tính và điện thoại mà không cần cài đặt ứng dụng. Hệ thống sử dụng công nghệ xử lý tín hiệu cốt lõi giúp lên dây đàn guitar free với độ nhạy tối ưu tuyệt đối.",
    seoP2: "Được tối ưu thuật toán xử lý âm thanh thông minh, công cụ này tự động nhận diện các tần số bao gồm cả các nhạc cụ phổ biến như bộ lên dây đàn ukulele trực tuyến miễn phí, chế độ dịch cung linh hoạt Half-Step Down dành cho người mới bắt đầu lẫn nghệ sĩ chuyên nghiệp."
  },
  en: {
    title: "Tuner Pro - Free Online Guitar Tuner | Accurate Audio Tool",
    description: "Free online guitar tuner app. Tune your acoustic guitar, electric guitar, and ukulele instantly in your browser with smart background noise cancellation.",
    autoMode: "🤖 Auto Mode",
    manualMode: "👉 Manual Mode",
    currentTarget: "Current Target",
    targetFreq: "Target Frequency",
    flat: "Flat",
    sharp: "Sharp",
    detected: "Detected",
    startBtn: "START TUNING FREE",
    listeningState: "🎤 Detecting string frequency...",
    stopBtn: "Stop",
    successTitle: "Perfectly Tuned!",
    successDesc: "All strings are perfectly set to the correct pitch!",
    resetBtn: "RESET TUNER",
    clearBtn: "Clear Ticks",
    guidancePluck: "Pluck a string to start",
    guidancePerfect: "In Tune ✓ Perfect",
    guidanceSharp: "Too Sharp ↗ (Loosen the string)",
    guidanceFlat: "Too Flat ↘ (Tighten the string)",
    seoHead: "About The Best Free Accurate Online Guitar Tuner",
    seoP1: "Welcome to Tuner Pro - the ultimate free online guitar tuner designed to work seamlessly across all computers and smartphones without downloading any app. Our core audio processing tech delivers free guitar tuning capabilities with professional precision.",
    seoP2: "Featuring advanced micro-pitch detection, this web tool instantly recognizes base frequencies for standard setups as well as free online ukulele tuning presets, and custom configurations like Half-Step Down for casual and professional musicians."
  }
};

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

function autoCorrelate(buffer: Float32Array, sampleRate: number): number {
  let SIZE = buffer.length;
  let rms = 0;
  for (let i = 0; i < SIZE; i++) rms += buffer[i] * buffer[i];
  rms = Math.sqrt(rms / SIZE);
  if (rms < 0.028) return -1;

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

export default function UltimatePremiumTuner() {
  const [lang, setLang] = useState<"vi" | "en">("vi");
  const [theme, setTheme] = useState<"light" | "dark">("light");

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

  const t = TRANSLATIONS[lang];

  const refs = useRef({ insType, mode, activeNoteIdx, tunedStatus, showSuccess, semitoneOffset });
  useEffect(() => { refs.current = { insType, mode, activeNoteIdx, tunedStatus, showSuccess, semitoneOffset }; }, [insType, mode, activeNoteIdx, tunedStatus, showSuccess, semitoneOffset]);

  useEffect(() => { resetTuner(); }, [insType, semitoneOffset]);

  useEffect(() => {
    document.title = t.title;
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute("content", t.description);
  }, [lang, t.title, t.description]);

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

      const hp = ctx.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 65;
      const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 450;

      source.connect(hp); hp.connect(lp); lp.connect(analyser);
      audioCtxRef.current = ctx; analyserRef.current = analyser;
      bufferRef.current = new Float32Array(analyser.fftSize);
      setIsListening(true);
      fetch("/api/notify", { method: "POST" }).catch(() => {});
    } catch (e) { alert(lang === "vi" ? "Vui lòng cấp quyền Microphone!" : "Please grant Microphone permission!"); }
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
  }, [isListening, lang]);

  const guidance = noteName === "--" ? { t: t.guidancePluck, s: theme === "light" ? "text-slate-500 font-bold" : "text-slate-400 font-bold" } :
                   Math.abs(cents) < 3 ? { t: t.guidancePerfect, s: "text-emerald-600 dark:text-emerald-400 font-extrabold" } :
                   cents > 3 ? { t: t.guidanceSharp, s: "text-rose-600 dark:text-rose-400 font-bold" } : { t: t.guidanceFlat, s: "text-amber-600 dark:text-amber-400 font-bold" };

  const currentTargetNote = INSTRUMENTS[insType].notes[activeNoteIdx];

  return (
    <main className={`min-h-screen flex flex-col items-center p-4 font-sans transition-colors duration-300 ${
      theme === "light" ? "bg-[#FAF8F5] text-slate-800" : "bg-slate-950 text-slate-100"
    }`}>
      
      {/* THANH ĐIỀU KHIỂN HỆ THỐNG */}
      <div className="w-full max-w-xl flex justify-between items-center mt-6 px-2">
        <button 
          onClick={() => setTheme(theme === "light" ? "dark" : "light")}
          className={`p-2.5 rounded-xl border text-xs font-bold shadow-sm transition-all ${
            theme === "light" ? "bg-white border-neutral-200 text-slate-700 hover:bg-slate-50" : "bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800"
          }`}
        >
          {theme === "light" ? "🌙 Dark Mode" : "☀️ Light Mode"}
        </button>

        <div className={`flex p-1 rounded-xl border text-xs font-bold shadow-sm ${
          theme === "light" ? "bg-white border-neutral-200" : "bg-slate-900 border-slate-800"
        }`}>
          <button onClick={() => setLang("en")} className={`px-4 py-1.5 rounded-lg transition-all ${lang === "en" ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "text-slate-400"}`}>English</button>
          <button onClick={() => setLang("vi")} className={`px-4 py-1.5 rounded-lg transition-all ${lang === "vi" ? "bg-slate-900 text-white dark:bg-white dark:text-slate-900" : "text-slate-400"}`}>Tiếng Việt</button>
        </div>
      </div>

      {/* KHỐI HỘP TUNER TRUNG TÂM */}
      <div className={`border rounded-[2.5rem] w-full max-w-xl p-8 shadow-2xl mt-6 relative overflow-hidden transition-all duration-300 ${
        theme === "light" ? "bg-white border-neutral-200/90 shadow-slate-200/60" : "bg-slate-900 border-slate-800 shadow-black/40"
      }`}>
        
        {/* Modal chúc mừng */}
        {showSuccess && (
          <div className={`absolute inset-0 z-50 flex flex-col items-center justify-center p-6 ${
            theme === "light" ? "bg-white/95" : "bg-slate-900/95"
          }`}>
            <div className="w-20 h-20 bg-emerald-500 rounded-full flex items-center justify-center text-4xl mb-4 shadow-xl shadow-emerald-200 dark:shadow-none">🎉</div>
            <h2 className={`text-3xl font-black ${theme === "light" ? "text-slate-900" : "text-white"}`}>{t.successTitle}</h2>
            <p className={theme === "light" ? "text-slate-600" : "text-slate-400"}>{t.successDesc}</p>
            <button onClick={resetTuner} className={`mt-8 px-10 py-4 font-bold rounded-2xl transition-transform active:scale-95 ${
              theme === "light" ? "bg-slate-900 text-white hover:bg-black" : "bg-white text-slate-900 hover:bg-slate-100"
            }`}>{t.resetBtn}</button>
          </div>
        )}

        {/* ========================================================= */}
        {/* ĐỔI MỚI HEADER: TÍCH HỢP NÚT GẠT SWITCH (TOGGLE) CAO CẤP */}
        {/* ========================================================= */}
        <header className="flex justify-between items-center mb-8">
          <div className={`flex p-1 rounded-2xl border ${theme === "light" ? "bg-slate-100 border-slate-200" : "bg-slate-950 border-slate-800"}`}>
            {["guitar", "ukulele"].map((k) => (
              <button key={k} onClick={() => setInsType(k as any)} className={`px-6 py-2 rounded-xl text-xs font-black transition-all capitalize ${
                insType === k ? "bg-white text-slate-900 dark:bg-slate-800 dark:text-white shadow-sm" : "text-slate-400"
              }`}>{k}</button>
            ))}
          </div>
          
          {/* Component thanh gạt công tắc dạng Switch Slide */}
          <div className="flex items-center gap-2.5">
            <span className={`text-xs font-black tracking-tight ${theme === "light" ? "text-slate-700" : "text-slate-300"}`}>
              {mode === "auto" ? t.autoMode : t.manualMode}
            </span>
            <button
              onClick={() => setMode(mode === "auto" ? "manual" : "auto")}
              aria-label="Toggle tuning mode"
              className={`w-12 h-6.5 rounded-full p-1 transition-colors duration-300 relative focus:outline-none shadow-inner border ${
                mode === "auto" 
                  ? "bg-emerald-500 border-emerald-400" 
                  : "bg-slate-200 dark:bg-slate-800 border-slate-300 dark:border-slate-700"
              }`}
            >
              <div
                className={`w-4.5 h-4.5 bg-white rounded-full shadow-md transform transition-transform duration-300 ${
                  mode === "auto" ? "translate-x-5.5" : "translate-x-0"
                }`}
              />
            </button>
          </div>
        </header>
        {/* ========================================================= */}

        {/* Khóa Tone (Standard / Drop) */}
        <div className={`grid grid-cols-3 gap-2 mb-8 p-1.5 rounded-[1.25rem] border ${
          theme === "light" ? "bg-slate-50 border-slate-100" : "bg-slate-950 border-slate-900"
        }`}>
          {OFFSET_OPTIONS.map(o => (
            <button key={o.semitones} onClick={() => setSemitoneOffset(o.semitones)} className={`py-2.5 rounded-xl text-[10px] font-bold transition-all ${
              semitoneOffset === o.semitones 
                ? "bg-white text-slate-900 dark:bg-slate-800 dark:text-white shadow-md border border-slate-200 dark:border-slate-700" 
                : "text-slate-400"
            }`}>{o.label}</button>
          ))}
        </div>

        {/* Màn hình hiển thị trung tâm (High Contrast) */}
        <div className={`rounded-3xl border p-8 text-center mb-6 transition-colors duration-200 ${
          theme === "light" ? "bg-slate-100/90 border-slate-200/80" : "bg-slate-950 border-slate-900"
        }`}>
          <p className={`text-[11px] font-black uppercase tracking-[0.2em] mb-2 ${
            theme === "light" ? "text-slate-600" : "text-slate-400"
          }`}>{t.currentTarget}</p>
          
          <div className={`text-8xl font-black tracking-tighter leading-none transition-colors duration-200 ${
            theme === "light" ? "text-slate-950" : "text-white"
          }`}>{noteName}</div>
          
          <p className={`text-xs font-bold mt-4 ${theme === "light" ? "text-slate-500" : "text-slate-400"}`}>
            {t.targetFreq}: <span className={`font-mono font-bold ${theme === "light" ? "text-slate-800" : "text-slate-200"}`}>
              {(currentTargetNote.baseFreq * Math.pow(2, semitoneOffset/12)).toFixed(2)}Hz
            </span>
          </p>
        </div>

        {/* Thanh Meter đồ thị màu nằm ngang */}
        <div className={`relative w-full h-20 rounded-2xl overflow-hidden mb-6 border shadow-inner group ${
          theme === "light" ? "border-slate-200/80" : "border-slate-800"
        }`}>
          <div className="absolute inset-0 bg-gradient-to-r from-orange-400 via-yellow-300 to-emerald-400 opacity-80"></div>
          <div className="absolute left-1/2 top-0 bottom-0 w-[2px] bg-white z-10 shadow-lg"></div>
          <div className="absolute left-4 top-2 text-[10px] font-black text-slate-900/40 uppercase">{t.flat}</div>
          <div className="absolute right-4 top-2 text-[10px] font-black text-slate-900/40 uppercase">{t.sharp}</div>
          <canvas ref={canvasRef} width={480} height={80} className="absolute inset-0 w-full h-full z-20 pointer-events-none" />
        </div>

        {/* Hướng dẫn thời gian thực */}
        <div className="text-center mb-8 h-12 flex flex-col justify-center">
          <h2 className={`text-2xl font-black tracking-tight leading-none ${guidance.s}`}>{guidance.t}</h2>
          {frequency > 0 && (
            <p className={`text-[10px] font-mono mt-2 uppercase font-bold tracking-widest ${
              theme === "light" ? "text-slate-600" : "text-slate-400"
            }`}>{t.detected}: {frequency.toFixed(2)} Hz</p>
          )}
        </div>

        {/* Cần Đàn Neon Động */}
        <div className={`w-full h-24 rounded-2xl mb-8 relative flex items-center justify-around px-6 shadow-2xl border-b-4 ${
          theme === "light" ? "bg-slate-950 border-slate-800" : "bg-black border-slate-900"
        }`}>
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
                 <span className={`text-[8px] font-bold ${active ? "text-slate-400" : "text-slate-800"}`}>{i + 1}</span>
               </div>
             );
           })}
        </div>

        {/* ========================================================= */}
        {/* BỔ SUNG KHU VỰC ĐIỀU HƯỚNG LƯỚI CHỌN DÂY ĐÀN KÈM NÚT CLEAR 🗑️ */}
        {/* ========================================================= */}
        <div className="flex justify-between items-center mb-3 px-1">
          <p className={`text-xs font-bold tracking-wide ${theme === "light" ? "text-slate-500" : "text-slate-400"}`}>
            {mode === "auto" ? "🤖 Automatic String Catching" : "👉 Choose a string to tune"}
          </p>
          
          {/* Nút Clear xóa nhanh tích xanh */}
          {tunedStatus.some(s => s) && (
            <button 
              onClick={resetTuner} 
              className={`px-3 py-1.5 text-[11px] font-black rounded-lg border flex items-center gap-1 transition-all hover:scale-105 active:scale-95 ${
                theme === "light" 
                  ? "bg-rose-50 border-rose-200 text-rose-600 hover:bg-rose-100" 
                  : "bg-rose-950/20 border-rose-900/40 text-rose-400 hover:bg-rose-950/30"
              }`}
            >
              🗑️ {t.clearBtn}
            </button>
          )}
        </div>
        {/* ========================================================= */}

        {/* Khối Lưới Chọn Dây (Manual Click) */}
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 mb-8">
          {INSTRUMENTS[insType].notes.map((n, i) => (
            <button key={i} onClick={()=>{setMode("manual"); setActiveNoteIdx(i); setNoteName(n.display);}} className={`py-4 rounded-2xl border-2 transition-all relative ${
              tunedStatus[i] 
                ? "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-950/20 dark:border-emerald-800 dark:text-emerald-400" 
                : activeNoteIdx === i 
                  ? "bg-white border-slate-900 text-slate-900 dark:bg-slate-800 dark:border-slate-100 dark:text-white shadow-xl -translate-y-1 font-black" 
                  : "bg-white border-slate-100 text-slate-500 hover:border-slate-200 dark:bg-slate-950 dark:border-slate-900 dark:text-slate-500"
            }`}>
              <div className="text-xs font-black">{n.display}</div>
              {tunedStatus[i] && <div className="absolute -top-1.5 -right-1.5 w-5 h-5 bg-emerald-500 text-white rounded-full text-[10px] flex items-center justify-center border-2 border-white shadow-lg">✓</div>}
            </button>
          ))}
        </div>

        {/* Nút kích hoạt chính */}
        <button 
          onClick={isListening ? () => setIsListening(false) : startTuning} 
          className={`w-full py-5 rounded-3xl font-black text-sm tracking-widest transition-all active:scale-[0.98] shadow-xl ${
            isListening 
              ? "bg-white border-2 border-slate-200 text-slate-400 dark:bg-slate-950 dark:border-slate-900 dark:text-slate-600" 
              : "bg-slate-900 text-white hover:bg-black dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 shadow-slate-200 dark:shadow-none"
          }`}
        >
          {isListening ? t.stopBtn.toUpperCase() : t.startBtn}
        </button>
      </div>

      {/* KHU VỰC BANNER QUẢNG CÁO CỐ ĐỊNH AN TOÀN */}
      <AdBanner />

      {/* KHỐI NỘI DUNG NGỮ NGHĨA DÀNH CHO SEO GOOGLE BOT */}
      <article className={`w-full max-w-2xl mt-10 p-8 border-t text-[11px] leading-relaxed text-center ${
        theme === "light" ? "border-slate-200 text-slate-500" : "border-slate-800 text-slate-500"
      }`}>
        <h2 className={`font-black text-xs mb-4 uppercase tracking-[0.2em] ${theme === "light" ? "text-slate-700" : "text-slate-400"}`}>
          {t.seoHead}
        </h2>
        <p className="mb-4">{t.seoP1}</p>
        <p>{t.seoP2}</p>
      </article>
    </main>
  );
}
