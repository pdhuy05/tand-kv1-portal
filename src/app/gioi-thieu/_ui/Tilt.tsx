"use client";

import { hasFinePointer, prefersReducedMotion } from "@/app/gioi-thieu/_core/env";
import { useRef, type ReactNode } from "react";

/** Khung nghiêng 3D nhẹ theo con trỏ. Chỉ chạy với chuột (không cảm ứng), tắt khi bật "giảm chuyển động". */
export default function Tilt({ className = "", max = 7, children }: { className?: string; max?: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const ok = () => hasFinePointer() && !prefersReducedMotion();
  return (
    <div
      ref={ref}
      className={`gt-tilt ${className}`}
      onPointerMove={(e) => {
        if (!ok()) return;
        const r = e.currentTarget.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        const s = e.currentTarget.style;
        s.setProperty("--rx", `${(-y * max).toFixed(2)}deg`);
        s.setProperty("--ry", `${(x * max).toFixed(2)}deg`);
        s.setProperty("--gx", `${((x + 0.5) * 100).toFixed(0)}%`);
        s.setProperty("--gy", `${((y + 0.5) * 100).toFixed(0)}%`);
      }}
      onPointerLeave={(e) => { e.currentTarget.style.setProperty("--rx", "0deg"); e.currentTarget.style.setProperty("--ry", "0deg"); }}
    >
      {children}
    </div>
  );
}