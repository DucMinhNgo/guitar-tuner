import { NextResponse } from "next/server";

export async function POST() {
    // Lấy dữ liệu cấu hình từ môi trường Server, Client không thể tiếp cận
    const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
    const CHAT_ID = process.env.TELEGRAM_CHAT_ID;

    if (!BOT_TOKEN || !CHAT_ID) {
        return NextResponse.json({ error: "Chưa cấu hình Token hệ thống" }, { status: 500 });
    }

    // Nội dung tin nhắn bạn muốn nhận
    const textMessage = `🔔 *Thông báo hệ thống*\n\n🎯 Có người vừa truy cập và bấm kích hoạt Microphone để sử dụng máy chỉnh dây đàn!\n⏰ Thời gian: ${new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}`;

    try {
        const telegramUrl = `https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`;

        // Server-side fetch bắn thẳng dữ liệu qua Telegram
        await fetch(telegramUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                chat_id: CHAT_ID,
                text: textMessage,
                parse_mode: "Markdown"
            })
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Lỗi gửi Telegram:", error);
        return NextResponse.json({ error: "Không thể bắn thông báo" }, { status: 500 });
    }
}
