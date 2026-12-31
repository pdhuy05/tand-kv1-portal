"use client";

import { useEffect } from "react";
import "./globals.css";

// Lỗi nghiêm trọng xảy ra ngay ở khung gốc (layout) — lúc này đầu báo/menu không còn, nên tự dựng trang độc lập.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="vi">
      <head><title>Có lỗi xảy ra</title></head>
      <body className="min-h-screen bg-paper text-ink">
        <main className="mx-auto max-w-3xl px-4 py-24 sm:px-6" role="alert">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-accent">Lỗi hệ thống</p>
          <h1 className="mt-3 font-serif text-4xl font-black leading-tight tracking-tight sm:text-5xl">Cổng thông tin tạm thời không truy cập được.</h1>
          <p className="mt-5 max-w-xl border-l-4 border-ink pl-4 text-base leading-relaxed text-neutral-700">
            Đã có sự cố ở phía chúng tôi. Hãy thử tải lại; nếu vẫn lỗi, vui lòng quay lại sau ít phút.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" onClick={reset} className="min-h-[44px] bg-ink px-6 font-mono text-xs font-bold uppercase tracking-widest text-paper hover:bg-accent">Thử lại</button>
            {/* Dùng thẻ a thường (không phải Link) vì lúc này bộ định tuyến của Next có thể đang hỏng */}
            <a href="/" className="inline-flex min-h-[44px] items-center border-2 border-ink px-6 font-mono text-xs font-bold uppercase tracking-widest hover:bg-ink hover:text-paper">Về trang chủ</a>
          </div>
          {error.digest && <p className="mt-8 font-mono text-[11px] text-neutral-500">Mã tham chiếu: {error.digest}</p>}
        </main>
      </body>
    </html>
  );
}