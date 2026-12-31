"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/app/gioi-thieu/_core/env";

export type Phase = "idle" | "armed" | "in";

/**
 * Hiện dần khi cuộn tới. Ba pha để không bao giờ "kẹt ẩn":
 *  idle  — mặc định (kể cả khi chưa chạy JS hay bật giảm chuyển động): mọi thứ hiển thị sẵn;
 *  armed — chỉ khi phần tử còn nằm dưới màn hình lúc tải: ẩn đi chờ được cuộn tới (đặt trước khi vẽ, không nháy);
 *  in    — đã vào màn hình: chạy chuỗi hiệu ứng một lần.
 */
export function useReveal<T extends HTMLElement>(threshold: number) {
  const ref = useRef<T>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || typeof IntersectionObserver === "undefined") return;
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.9 && r.bottom > 0) { setPhase("in"); return; }
    setPhase("armed");
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { setPhase("in"); io.disconnect(); } }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, phase] as const;
}