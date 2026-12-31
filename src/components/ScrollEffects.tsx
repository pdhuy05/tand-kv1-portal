"use client";

import { useEffect } from "react";
import "./scroll-reveal.css";

/**
 * Bộ điều khiển hiệu ứng cuộn dùng chung (không cần thư viện ngoài). Gắn thuộc tính data-* vào phần tử:
 *
 *  data-reveal="up|left|right|scale|row|rule|mask"  hiện khi cuộn tới, ẩn lại khi ra khỏi màn hình → cuộn xuống hay lên đều chạy
 *  style="--d:120ms"                                 độ trễ so le giữa các phần tử
 *  data-count="19" [data-pad="2"]                    số đếm chạy từ 0 mỗi lần vào khung nhìn
 *  data-parallax="0.15"                              trượt nhanh/chậm hơn trang khi cuộn (âm = ngược chiều)
 *  data-draw                                         đặt biến --p (0→1) theo mức cuộn qua phần tử
 *  #read-progress                                    thanh tiến độ đọc
 *
 * Phần tử được thêm vào sau (dữ liệu tải về, đổi bộ lọc, đổi trang…) được nhận tự động qua MutationObserver.
 * Lưu ý: phần tử có data-reveal phải có className cố định (đừng đổi className theo state), nếu không React sẽ xóa mất class .is-in.
 * Người dùng bật "giảm chuyển động" → hiện sẵn, không chạy hiệu ứng.
 */
export default function ScrollEffects() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const bar = document.getElementById("read-progress");
    const timers = new WeakMap<HTMLElement, number>();
    const seen = new WeakSet<Element>();

    const fmt = (el: HTMLElement, v: number) => {
      const pad = Number(el.dataset.pad || 0);
      el.textContent = String(Math.round(v)).padStart(pad, "0");
    };
    const stop = (el: HTMLElement) => cancelAnimationFrame(timers.get(el) || 0);
    const runCount = (el: HTMLElement) => {
      const target = Number(el.dataset.count);
      stop(el);
      if (reduce || !Number.isFinite(target)) return fmt(el, target);
      const t0 = performance.now();
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / 1400);
        fmt(el, target * (1 - Math.pow(1 - k, 3))); // easeOutCubic
        if (k < 1) timers.set(el, requestAnimationFrame(tick));
      };
      timers.set(el, requestAnimationFrame(tick));
    };

    // Hiện/ẩn hai chiều. Cuộn xuống: vào từ cạnh dưới. Cuộn lên: vào từ cạnh trên (data-from="top" đảo chiều trượt).
    const onEntry = (e: IntersectionObserverEntry) => {
      const el = e.target as HTMLElement;
      const isReveal = el.hasAttribute("data-reveal");
      const isCount = el.hasAttribute("data-count");
      if (e.intersectionRatio >= 0.12) {
        el.dataset.from = e.boundingClientRect.top < (e.rootBounds?.top ?? 0) + 1 ? "top" : "bottom";
        if (isReveal) el.classList.add("is-in");
        if (isCount && !el.dataset.on) { el.dataset.on = "1"; runCount(el); }
      } else if (!e.isIntersecting) {
        el.dataset.from = e.boundingClientRect.top < 0 ? "top" : "bottom";
        if (isReveal) el.classList.remove("is-in");
        if (isCount) { delete el.dataset.on; stop(el); fmt(el, 0); }
      }
    };
    const io = reduce
      ? null
      : new IntersectionObserver((es) => es.forEach(onEntry), { threshold: [0, 0.12], rootMargin: "0px 0px -6% 0px" });

    const SEL = "[data-reveal],[data-count]";
    const adopt = (root: Element | Document) => {
      const list: HTMLElement[] = [];
      if (root instanceof HTMLElement && root.matches(SEL)) list.push(root);
      root.querySelectorAll<HTMLElement>(SEL).forEach((el) => list.push(el));
      for (const el of list) {
        if (seen.has(el)) continue;
        seen.add(el);
        if (io) io.observe(el);
        else {
          if (el.hasAttribute("data-reveal")) el.classList.add("is-in");
          if (el.hasAttribute("data-count")) fmt(el, Number(el.dataset.count));
        }
      }
    };
    adopt(document);
    const mo = new MutationObserver((muts) => {
      for (const m of muts) m.addedNodes.forEach((n) => { if (n.nodeType === 1) adopt(n as Element); });
    });
    mo.observe(document.body, { childList: true, subtree: true });

    // Vòng lặp cuộn: parallax, vẽ đường, thanh tiến độ
    let raf = 0;
    const frame = () => {
      raf = 0;
      const vh = window.innerHeight;
      const y = window.scrollY;
      const max = document.documentElement.scrollHeight - vh;
      if (bar) {
        const v = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
        // Mặc định chạy ngang (scaleX) như trước giờ; đặt data-axis="y" trên phần tử để chạy dọc.
        bar.style.transform = bar.dataset.axis === "y" ? `scaleY(${v})` : `scaleX(${v})`;
      }

      document.querySelectorAll<HTMLElement>("[data-parallax]").forEach((el) => {
        if (reduce) return;
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) return;
        const speed = Number(el.dataset.parallax || 0.15);
        el.style.setProperty("--py", `${(-(r.top + r.height / 2 - vh / 2) * speed).toFixed(1)}px`);
      });
      document.querySelectorAll<HTMLElement>("[data-draw]").forEach((el) => {
        const r = el.getBoundingClientRect();
        const p = (vh * 0.7 - r.top) / Math.max(1, r.height + vh * 0.1);
        el.style.setProperty("--p", String(reduce ? 1 : Math.min(1, Math.max(0, p))));
      });
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(frame); };
    frame();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      io?.disconnect();
      mo.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return null;
}