"use client";

import { useEffect } from "react";

export default function AdBanner() {
  useEffect(() => {
    try {
      // Kích hoạt nạp quảng cáo AdSense sau khi UI hoàn tất hiển thị
      ((window as any).adsbygoogle = (window as any).adsbygoogle || []).push({});
    } catch (e) {
      console.error("AdSense placement error:", e);
    }
  }, []);

  return (
    <div className="w-full max-w-xl mx-auto my-6 flex justify-center items-center overflow-hidden rounded-xl border border-neutral-200/40 bg-neutral-50 p-2">
      {/* Cố định khung hiển thị 468x60 để không làm dịch chuyển bố cục máy chỉnh dây đàn */}
      <ins
        className="adsbygoogle"
        style={{ display: "inline-block", width: "468px", height: "60px" }}
        data-ad-client="ca-pub-4634321890207694"
        data-ad-slot="1234567890" // Hết lỗi chữ! Thay bằng 10 số thực tế của bạn khi AdSense kích hoạt
      ></ins>
    </div>
  );
}
