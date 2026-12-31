"use client";

import { useEffect, useRef } from "react";

/**
 * Ngăn kéo trượt từ bên phải dùng chung cho các biểu mẫu thêm/sửa trong khu quản trị.
 * - Esc hoặc bấm nền tối để đóng (gọi onClose, nơi gọi tự hỏi "bỏ thay đổi?" nếu cần).
 * - Khóa cuộn trang phía sau khi mở; đóng thì trả lại. Nội dung cuộn riêng, chân (footer) luôn thấy.
 * - Khi đóng, toàn bộ nội dung bị ẩn khỏi bàn phím và trình đọc màn hình (visibility: hidden).
 */
export default function AdminDrawer({
  open, onClose, title, subtitle, footer, children, width = "max-w-[34rem]",
}: {
  open: boolean; onClose: () => void; title: string; subtitle?: string; footer?: React.ReactNode; children: React.ReactNode; width?: string;
}) {
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panelRef.current?.focus();
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  return (
    <div className={`fixed inset-0 z-[80] transition-[visibility] ${open ? "visible" : "invisible delay-300"}`} aria-hidden={!open}>
      <div onClick={onClose} className={`absolute inset-0 bg-ink/40 transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`} />
      <aside ref={panelRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title}
        className={`absolute right-0 top-0 flex h-full w-full ${width} flex-col border-l-2 border-ink bg-paper outline-none transition-transform duration-300 ease-out motion-reduce:transition-none ${open ? "translate-x-0" : "translate-x-full"}`}>
        <header className="flex shrink-0 items-start justify-between gap-3 border-b border-rule px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 className="font-serif text-xl font-black leading-tight">{title}</h2>
            {subtitle && <p className="mt-1 text-[13px] text-[var(--muted)]">{subtitle}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng" className="flex h-9 w-9 shrink-0 items-center justify-center text-xl leading-none text-[var(--muted)] transition-colors hover:bg-[var(--page)] hover:text-ink">×</button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && <footer className="shrink-0 border-t-2 border-ink bg-paper px-5 py-3 sm:px-6">{footer}</footer>}
      </aside>
    </div>
  );
}