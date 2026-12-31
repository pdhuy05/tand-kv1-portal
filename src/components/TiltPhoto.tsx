"use client";

import type { ReactNode } from "react";

/**
 * Khung nghiêng nhẹ theo vị trí chuột (hiệu ứng "nhấc ảnh lên xem").
 * Tách riêng thành Client Component vì cần onMouseMove/onMouseLeave —
 * trang gọi nó (vd /gioi-thieu/page.tsx) là Server Component nên không thể
 * gắn thẳng hàm xử lý sự kiện vào JSX render ở đó.
 */
export default function TiltPhoto({ className = "", children }: { className?: string; children: ReactNode }) {
  return (
    <div
      className={`tilt-photo ${className}`}
      onMouseMove={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5; // -0.5 → 0.5
        const py = (e.clientY - r.top) / r.height - 0.5;
        e.currentTarget.style.transform = `perspective(600px) rotateY(${px * 10}deg) rotateX(${-py * 10}deg) scale(1.02)`;
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.transform = "";
      }}
    >
      {children}
    </div>
  );
}