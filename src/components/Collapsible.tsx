"use client";

import { useState } from "react";

function IconPlus({ open }: { open: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      aria-hidden
      className={`h-4 w-4 transition-transform duration-200 ${open ? "rotate-45" : ""}`}
    >
      <path d="M10 3v14M3 10h14" />
    </svg>
  );
}

/** Khối thu gọn/mở ra dùng chung — bấm vào tiêu đề để bật/tắt nội dung bên trong.
 *  Dấu + xoay 45° khi mở (theo chuẩn Newsprint). */
export default function Collapsible({
  title,
  subtitle,
  icon,
  badge,
  defaultOpen = false,
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border border-ink bg-paper">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex min-h-[44px] w-full items-center justify-between gap-3 p-4 text-left transition-colors duration-200 hover:bg-neutral-100 sm:p-6"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          {icon}
          <span className="min-w-0">
            <span className="block font-mono text-xs uppercase tracking-widest">{title}</span>
            {subtitle && <span className="mt-0.5 block text-xs font-normal normal-case text-[var(--muted)]">{subtitle}</span>}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {badge}
          <IconPlus open={open} />
        </span>
      </button>
      <div className={`grid transition-all duration-300 ease-in-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
        <div className="overflow-hidden">
          <div className="border-t border-ink p-4 sm:p-6">{children}</div>
        </div>
      </div>
    </section>
  );
}