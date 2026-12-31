"use client";

import { useEffect } from "react";
import { canHover, prefersReducedMotion } from "@/app/gioi-thieu/_core/env";

const CARD = ".gt-stat, .gt-grp li, .gt-pw__stage, .gt-fj__place, .gt-fj__way, .gt-fj__sheet";

/** Ánh sáng vàng đi theo con trỏ trên thẻ: một bộ lắng nghe cho cả trang, chỉ đặt --mx/--my (không render gì). Tắt trên màn cảm ứng / giảm chuyển động. */
export default function Spot() {
  useEffect(() => {
    if (!canHover() || prefersReducedMotion()) return;
    let raf = 0, last: PointerEvent | null = null;
    const apply = () => {
      raf = 0;
      const e = last; if (!e) return;
      const el = (e.target as Element | null)?.closest?.(CARD) as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${e.clientX - r.left}px`);
      el.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    const move = (e: PointerEvent) => { last = e; if (!raf) raf = requestAnimationFrame(apply); };
    document.addEventListener("pointermove", move, { passive: true });
    return () => { document.removeEventListener("pointermove", move); if (raf) cancelAnimationFrame(raf); };
  }, []);
  return null;
}