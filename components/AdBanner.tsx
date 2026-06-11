"use client";

import { useEffect, useRef } from "react";

export default function AdBanner() {
  const adInitialized = useRef(false);

  useEffect(() => {
    // Ngăn chặn tuyệt đối việc push lặp dữ liệu gây lỗi HTTP 400
    if (adInitialized.current) return;

    try {
      if (typeof window !== "undefined") {
        const adsbygoogle = (window as any).adsbygoogle || [];
        adsbygoogle.push({});
        adInitialized.current = true;
      }
    } catch (e) {
      console.error("AdSense tracking error:", e);
    }
  }, []);

  return (
    <div className="w-full max-w-xl mx-auto my-6 flex flex-col justify-center items-center overflow-hidden rounded-2xl border border-neutral-200/60 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm min-h-[90px]">
      <ins
        className="adsbygoogle"
        style={{ display: "block", width: "468px", height: "60px" }}
        data-ad-client="ca-pub-4634321890207694"
        // LƯU Ý: Thay "1234567890" bằng 10 số thật từ trang chủ AdSense của bạn để hết sạch lỗi 400 nhé!
        data-ad-slot="1234567890"
        data-full-width-responsive="false"
      ></ins>
    </div>
  );
}