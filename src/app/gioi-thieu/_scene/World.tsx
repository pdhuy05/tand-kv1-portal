"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { World as WorldApi, WorldOpts } from "./scene";
import { canWebGL2, hasFinePointer, isSmallScreen, prefersReducedMotion } from "@/app/gioi-thieu/_core/env";

type Mode = "init" | "webgl" | "static";
const useIso = typeof window === "undefined" ? useEffect : useLayoutEffect;
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/**
 * Khung của cả trang: một canvas WebGL cố định phía sau toàn bộ nội dung.
 * Mọi chương là một phần tử [data-chapter] xếp liền nhau; vị trí cuộn được đổi thành MỘT biến hành trình `s`
 * (0 → số chương) rồi đưa cho cảnh 3D. Không WebGL / bật "giảm chuyển động" / máy yếu → chế độ tĩnh: nội dung vẫn đủ,
 * ảnh phối cảnh gốc thay cho cảnh 3D, không ghim cuộn.
 */
export default function World({ counts, children }: { counts: WorldOpts["counts"]; children: ReactNode }) {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<Mode>("init");
  const [ready, setReady] = useState(false);

  // Quyết định chế độ trước khi vẽ lần đầu để bố cục không nhảy
  useIso(() => {
    const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
    const reduce = prefersReducedMotion();
    const weak = ((nav.hardwareConcurrency ?? 8) <= 2 && (nav.deviceMemory ?? 8) <= 2) || !!nav.connection?.saveData;
    setMode(reduce || weak || !canWebGL2() ? "static" : "webgl");
  }, []);

  useEffect(() => {
    if (mode !== "webgl") return;
    const el = root.current!, cv = canvas.current!;
    const small = isSmallScreen();
    const fine = hasFinePointer();
    let world: WorldApi | null = null;
    let raf = 0, alive = true, running = false;
    let mx = 0, my = 0, tx = 0, ty = 0;

    const journey = () => {
      const chapters = el.querySelectorAll<HTMLElement>("[data-chapter]");
      const mid = window.innerHeight * 0.5;
      let s = 0;
      for (let i = chapters.length - 1; i >= 0; i--) {
        const r = chapters[i].getBoundingClientRect();
        if (mid >= r.top || i === 0) { s = i + clamp((mid - r.top) / Math.max(1, r.height)); break; }
      }
      return s;
    };

    const fallback = () => { alive = false; running = false; cancelAnimationFrame(raf); world?.dispose(); world = null; setMode("static"); };

    const frame = (t: number) => {
      if (!running) return;
      raf = requestAnimationFrame(frame);
      mx += (tx - mx) * 0.06; my += (ty - my) * 0.06;
      world?.render({ s: journey(), mx, my, t });
    };
    const start = () => { if (running || !alive || !world) return; running = true; raf = requestAnimationFrame(frame); };
    const stop = () => { running = false; cancelAnimationFrame(raf); };

    const onMove = (e: PointerEvent) => { tx = (e.clientX / window.innerWidth - 0.5) * 2; ty = (e.clientY / window.innerHeight - 0.5) * 2; };
    const onVis = () => { if (document.hidden) stop(); else start(); };
    const onLost = (e: Event) => { e.preventDefault(); fallback(); };
    document.addEventListener("visibilitychange", onVis);
    cv.addEventListener("webglcontextlost", onLost);
    if (fine) window.addEventListener("pointermove", onMove, { passive: true });
    const ro = new ResizeObserver(() => world?.resize());
    ro.observe(cv);

    const opts: WorldOpts = { mobile: small, maxDpr: small ? 1.5 : 2, particles: small ? 90 : 260, counts };
    import("./scene")
      .then(({ createWorld }) => {
        if (!alive) return;
        try {
          world = createWorld(cv, opts, () => { setReady(true); }, fallback);
          start();
        } catch { fallback(); }
      })
      .catch(fallback);

    return () => {
      alive = false; stop();
      ro.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      cv.removeEventListener("webglcontextlost", onLost);
      window.removeEventListener("pointermove", onMove);
      world?.dispose();
    };
  }, [mode, counts]);

  return (
    <main ref={root} className="gt" data-mode={mode} data-ready={ready || undefined}>
      <canvas ref={canvas} className="gt-canvas" aria-hidden />
      {children}
    </main>
  );
}