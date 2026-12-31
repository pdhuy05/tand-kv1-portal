"use client";

import { useEffect, useRef, useState } from "react";

type Row = readonly [date: string, title: string, text: string];
const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/**
 * Chương 02. Bốn mốc lịch sử là bốn "điểm dừng" của camera trong hành lang kính (cảnh 3D nằm ở canvas chung).
 * Cuộn một màn hình = sang một mốc; vị trí camera và chữ dùng chung một mốc thời gian nên luôn khớp nhau.
 * Chữ của mốc đang xem hiện ở phía đối diện tấm kính, các mốc khác lùi vào chiều sâu rồi mờ đi.
 * Chế độ tĩnh / tắt JS: danh sách dọc bình thường, đủ nội dung.
 */
export default function Timeline({ items, head, foot }: { items: readonly Row[]; head: React.ReactNode; foot?: React.ReactNode }) {
  const n = items.length;
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const cards = useRef<(HTMLLIElement | null)[]>([]);
  const [live, setLive] = useState(false);
  const [active, setActive] = useState(0);
  const [reach, setReach] = useState(0); // mốc mà vạch tiến độ đã chạm tới (chấm sáng đúng lúc vạch tới nơi)

  useEffect(() => {
    const w = wrap.current!, root = w.closest(".gt")!;
    const sync = () => setLive(root.getAttribute("data-mode") === "webgl");
    sync();
    const mo = new MutationObserver(sync);
    mo.observe(root, { attributes: true, attributeFilter: ["data-mode"] });
    return () => mo.disconnect();
  }, []);

  useEffect(() => {
    if (!live) return;
    const w = wrap.current!, stg = stage.current!;
    let target = 0, t = 0, raf = 0, last = -1, lastReach = -1;
    const draw = () => {
      raf = 0;
      const r = w.getBoundingClientRect();
      const span = Math.max(1, r.height - stg.offsetHeight);
      target = clamp(-r.top / span) * (n - 1);
      t += (target - t) * 0.16;
      const settled = Math.abs(target - t) < 0.002;
      if (settled) t = target;
      cards.current.forEach((c, i) => {
        if (!c) return;
        const d = i - t, a = Math.abs(d);
        const o = clamp(1 - a * 1.5);
        c.style.opacity = o.toFixed(3);
        c.style.transform = `translate3d(0, ${(d * 34).toFixed(1)}px, ${(-a * 120).toFixed(0)}px)`;
        c.style.visibility = o < 0.01 ? "hidden" : "visible";
        c.style.pointerEvents = a < 0.5 ? "auto" : "none";
      });
      stg.style.setProperty("--tp", String(n > 1 ? t / (n - 1) : 0));
      const a = Math.round(t);
      stg.dataset.side = a % 2 === 0 ? "r" : "l"; // tiêu đề chương đứng cùng phía với chữ của mốc, nhường phía kia cho tấm kính
      if (a !== last) { last = a; setActive(a); }
      const rc = Math.min(n - 1, Math.floor(t + 0.04));
      if (rc !== lastReach) { lastReach = rc; setReach(rc); }
      if (!settled) raf = requestAnimationFrame(draw);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
    kick();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick);
    return () => { window.removeEventListener("scroll", kick); window.removeEventListener("resize", kick); if (raf) cancelAnimationFrame(raf); };
  }, [live, n]);

  const go = (i: number) => {
    const w = wrap.current!, stg = stage.current!;
    const span = w.offsetHeight - stg.offsetHeight;
    const y = w.getBoundingClientRect().top + window.scrollY + (i / (n - 1)) * span;
    window.scrollTo({ top: y, behavior: "smooth" });
  };

  return (
    <div ref={wrap} className={`gt-tl ${live ? "is-live" : ""}`} style={{ "--n": n } as React.CSSProperties}>
      <div ref={stage} className="gt-tl__stage">
        <div className="gt-tl__head">{head}</div>
        <ol className="gt-tl__cards">
          {items.map(([date, t, x], i) => {
            const now = i === n - 1;
            return (
              <li key={date} ref={(el) => { cards.current[i] = el; }} className="gt-tl__card" data-side={i % 2 === 0 ? "r" : "l"} data-focal={now || undefined} aria-current={live && i === active ? "step" : undefined}>
                <p className="gt-tl__no"><b>{String(i + 1).padStart(2, "0")}</b> / {String(n).padStart(2, "0")}</p>
                <p className="gt-tl__date">{date}</p>
                {now && <p className="gt-tl__tag">Mốc chính thức</p>}
                <h3>{t}</h3>
                <p className="gt-tl__text">{x}</p>
              </li>
            );
          })}
        </ol>
        {live && (
          <div className="gt-tl__rail" role="group" aria-label="Chọn mốc thời gian"
            onKeyDown={(e) => { if (e.key === "ArrowRight") { e.preventDefault(); go(Math.min(n - 1, active + 1)); } if (e.key === "ArrowLeft") { e.preventDefault(); go(Math.max(0, active - 1)); } }}>
            <span className="gt-tl__line" aria-hidden><i /></span>
            {items.map(([date], i) => (
              <button key={date} type="button" onClick={() => go(i)} aria-pressed={i === active} aria-label={`Mốc ${i + 1}: ${date}`} data-on={i <= reach}>
                <b>{String(i + 1).padStart(2, "0")}</b><span>{date}</span>
              </button>
            ))}
          </div>
        )}
        {foot && <div className="gt-tl__foot">{foot}</div>}
      </div>
    </div>
  );
}