"use client";

import { useEffect, useState } from "react";

const SHOW_AFTER = 400; // px: cuộn quá mức này thì nút mới hiện

/** Nút "Lên đầu trang" nổi ở góc phải dưới, có ở mọi trang (gắn trong layout).
 *  - Ẩn khi đang ở đầu trang, trượt lên + hiện dần khi cuộn xuống.
 *  - Vạch đỏ ở chân nút chạy theo % đã đọc → vừa là nút vừa là thước tiến độ.
 *  - Nằm dưới hộp thoại/lịch (z thấp hơn) và tránh thanh Home trên iPhone (safe-area). */
export default function BackToTop() {
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setVisible(y > SHOW_AFTER);
      setProgress(max > 0 ? Math.min(1, Math.max(0, y / max)) : 0);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  function toTop() {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <button
      type="button"
      onClick={toTop}
      aria-label="Lên đầu trang"
      title="Lên đầu trang"
      tabIndex={visible ? 0 : -1}
      aria-hidden={!visible}
      style={{ bottom: "calc(1rem + env(safe-area-inset-bottom, 0px))" }}
      className={`group fixed right-4 z-[45] flex h-14 w-14 flex-col items-center justify-center gap-0.5 overflow-hidden border-2 border-ink bg-paper text-ink shadow-[4px_4px_0_0_var(--ink)] transition-all duration-300 hover:-translate-y-1 hover:bg-ink hover:text-paper hover:shadow-[4px_8px_0_0_var(--accent)] focus-visible:outline-offset-4 active:translate-y-0 sm:right-6 sm:h-16 sm:w-16 ${
        visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-6 opacity-0"
      }`}
    >
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden className="h-5 w-5 transition-transform duration-300 group-hover:-translate-y-0.5">
        <path d="M10 16V4M4.5 9.5 10 4l5.5 5.5" strokeLinecap="square" />
      </svg>
      <span className="font-mono text-[9px] uppercase tracking-widest">Đầu trang</span>
      {/* Thước tiến độ đọc */}
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-[3px] bg-rule">
        <span className="block h-full origin-left bg-accent" style={{ transform: `scaleX(${progress})` }} />
      </span>
    </button>
  );
}