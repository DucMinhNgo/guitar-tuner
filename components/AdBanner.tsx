"use client";

import { useEffect, useRef, useState } from "react";

export default function AdBanner() {
  const adInitialized = useRef(false);
  const [isProduction, setIsProduction] = useState(false);

  useEffect(() => {
    // Kiểm tra nếu đang chạy ở môi trường sản xuất thực tế (Không phải localhost hay beta tạm thời)
    // Bạn có thể thay 'yourdomain.com' bằng tên miền chính thức của bạn sau này
    const isProdDomain = window.location.hostname !== "localhost" && !window.location.hostname.includes("beta");
    setIsProduction(isProdDomain);

    if (!isProdDomain || adInitialized.current) return;

    try {
      const adsbygoogle = (window as any).adsbygoogle || [];
      adsbygoogle.push({});
      adInitialized.current = true;
    } catch (e) {
      console.error("AdSense placement error:", e);
    }
  }, []);

  // Nếu ở môi trường thử nghiệm (Beta/Local), hiện khung đỡ giả lập để không bị lỗi 400
  if (!isProduction) {
    return (
      <div className="w-full max-w-xl mx-auto my-6 flex justify-center items-center h-[90px] rounded-2xl border border-dashed border-neutral-300 dark:border-slate-800 bg-neutral-50 dark:bg-slate-900/40 p-4">
        <span className="text-xs font-mono text-neutral-400 dark:text-slate-600 tracking-wider">
          [ Vùng hiển thị AdSense - Sẽ kích hoạt khi có mã Slot thật & Domain được duyệt ]
        </span>
      </div>
    );
  }

  // Khung quảng cáo thật khi chạy trên trang chính thức
  return (
    <div className="w-full max-w-xl mx-auto my-6 flex justify-center items-center overflow-hidden rounded-2xl border border-neutral-200/60 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-sm min-h-[90px]">
      <ins
        className="adsbygoogle"
        style={{ display: "block", width: "468px", height: "60px" }}
        data-ad-client="ca-pub-4634321890207694"
        data-ad-slot="1234567890" // Thay bằng mã slot thật khi web được duyệt
        data-full-width-responsive="false"
      ></ins>
    </div>
  );
}
