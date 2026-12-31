import type { Metadata } from "next";
import Link from "next/link";
import { site } from "@/config/site";

export const metadata: Metadata = { title: "Không tìm thấy trang" };

// Hiện khi địa chỉ không tồn tại (và khi trang gọi notFound()). Trả mã HTTP 404 chuẩn để công cụ tìm kiếm không lập chỉ mục.
export default function NotFound() {
  return (
    <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-24">
      <p className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-accent">Lỗi 404</p>
      <h1 className="mt-3 font-serif text-4xl font-black leading-tight tracking-tight sm:text-5xl">Không tìm thấy trang này.</h1>
      <p className="mt-5 max-w-xl border-l-4 border-ink pl-4 text-base leading-relaxed text-neutral-700">
        Địa chỉ bạn mở có thể đã bị gõ sai, hoặc nội dung đã được di chuyển hay gỡ bỏ. Hãy chọn một mục bên dưới để tiếp tục.
      </p>

      <nav aria-label="Các trang chính" className="mt-8 border-t-2 border-ink">
        <ul className="divide-y divide-rule">
          {site.nav.map((n) => (
            <li key={n.key}>
              <Link href={n.href} className="group flex min-h-[48px] items-center justify-between gap-4 py-3 font-serif text-lg font-bold transition-colors hover:text-accent">
                {n.label}
                <span aria-hidden className="font-mono text-accent transition-transform group-hover:translate-x-1">→</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </main>
  );
}