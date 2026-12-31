"use client";

import { useEffect } from "react";
import Link from "next/link";

/** Khung báo lỗi dùng chung cho trang công khai và khu quản trị. Không lộ chi tiết kỹ thuật cho người dân;
 *  chi tiết vẫn được ghi ra console và nhật ký máy chủ, kèm mã tham chiếu (digest) để tra cứu. */
export default function ErrorPanel({
  error, reset, admin = false,
}: { error: Error & { digest?: string }; reset: () => void; admin?: boolean }) {
  useEffect(() => {
    console.error(error);
    document.title = admin ? "Có lỗi xảy ra · Quản trị" : "Có lỗi xảy ra";
  }, [error, admin]);

  return (
    <main className={`mx-auto max-w-3xl px-4 sm:px-6 ${admin ? "py-12" : "py-16 sm:py-24"}`} role="alert">
      <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-accent">Lỗi hệ thống</p>
      <h1 className="mt-3 font-serif text-4xl font-black leading-tight tracking-tight sm:text-5xl">Trang này tạm thời không hiển thị được.</h1>
      <p className="mt-5 max-w-xl border-l-4 border-ink pl-4 text-base leading-relaxed text-neutral-700">
        {admin
          ? "Đã có lỗi khi tải trang quản trị. Dữ liệu của bạn không bị mất. Hãy thử tải lại; nếu vẫn lỗi, hãy chuyển sang mục khác ở menu bên trái."
          : "Đã có sự cố ở phía chúng tôi, không phải do thao tác của bạn. Hãy thử tải lại trang, hoặc quay về trang chủ và thử lại sau ít phút."}
      </p>

      <div className="mt-8 flex flex-wrap gap-3">
        <button type="button" onClick={reset}
          className="min-h-[44px] bg-ink px-6 font-mono text-xs font-bold uppercase tracking-widest text-paper transition-colors hover:bg-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink">
          Thử lại
        </button>
        <Link href={admin ? "/admin" : "/"}
          className="inline-flex min-h-[44px] items-center border-2 border-ink px-6 font-mono text-xs font-bold uppercase tracking-widest transition-colors hover:bg-ink hover:text-paper">
          {admin ? "Về tổng quan" : "Về trang chủ"}
        </Link>
      </div>

      {error.digest && <p className="mt-8 font-mono text-[11px] text-neutral-500">Mã tham chiếu: {error.digest}</p>}
    </main>
  );
}