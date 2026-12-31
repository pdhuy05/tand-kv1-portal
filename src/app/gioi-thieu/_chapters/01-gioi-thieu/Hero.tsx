"use client";

import { useEffect, useRef } from "react";
import { CHAPTERS } from "@/app/gioi-thieu/_core/chapters";
import { goToChapter } from "@/app/gioi-thieu/_core/env";

type Stat = { n: string; l: string };
type Props = { kicker: string; title: string[]; sub: string; lead: string; stats: Stat[]; slogan?: string };

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/**
 * Chương 01. Cảnh 3D nằm ở canvas cố định của cả trang; ở đây chỉ có lớp chữ.
 * Phần mở đầu cao 380svh, sân khấu chữ dính màn hình: cuộn = camera tiến lại gần công trình (bên World), đồng thời ba "cảnh" chữ
 * nối nhau qua biến CSS --a/--b/--c: (A) tên cơ quan → (B) giới thiệu chung → (C) số liệu.
 * Chế độ tĩnh: ảnh phối cảnh gốc, chữ xếp sẵn, không ghim cuộn.
 */
export default function Hero({ kicker, title, sub, lead, stats, slogan }: Props) {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current!, stg = stage.current!;
    const counters = Array.from(stg.querySelectorAll<HTMLElement>("[data-gt-count]"));
    const last = new Map<HTMLElement, number>();
    let raf = 0, p = 0, cp = 0;
    const draw = () => {
      raf = 0;
      const pinned = el.closest(".gt")?.getAttribute("data-mode") === "webgl";
      const r = el.getBoundingClientRect();
      const span = r.height - stg.offsetHeight;
      const target = pinned && span > 1 ? clamp(-r.top / span) : 0;
      p += (target - p) * 0.2; if (Math.abs(target - p) < 0.0005) p = target;
      const still = !pinned;
      stg.style.setProperty("--a", (still ? 0 : smooth(0.1, 0.22, p)).toFixed(3));
      stg.style.setProperty("--b", (still ? 1 : smooth(0.2, 0.3, p) * (1 - smooth(0.5, 0.58, p))).toFixed(3));
      stg.style.setProperty("--c", (still ? 1 : smooth(0.56, 0.66, p) * (1 - smooth(0.9, 0.99, p))).toFixed(3));
      stg.style.setProperty("--p", p.toFixed(3));
      const k = still ? 1 : 1 - Math.pow(1 - smooth(0.56, 0.72, p), 3);
      cp += (k - cp) * 0.35;
      for (const n of counters) {
        const v = Math.round(Number(n.dataset.gtCount) * (Math.abs(k - cp) < 0.004 ? k : cp));
        if (last.get(n) === v) continue;
        last.set(n, v);
        n.textContent = String(v).padStart(Number(n.dataset.pad || 0), "0");
      }
      if (Math.abs(target - p) > 0.0005 || Math.abs(k - cp) > 0.004) raf = requestAnimationFrame(draw);
    };
    const kick = () => { if (!raf) raf = requestAnimationFrame(draw); };
    kick();
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", kick);
    const mo = new MutationObserver(kick);
    mo.observe(el.closest(".gt")!, { attributes: true, attributeFilter: ["data-mode"] });
    return () => { window.removeEventListener("scroll", kick); window.removeEventListener("resize", kick); mo.disconnect(); if (raf) cancelAnimationFrame(raf); };
  }, []);

  return (
    <section ref={root} id="gioi-thieu" data-chapter="0" className="gt-hero" aria-label="Giới thiệu chung">
      {/* Ảnh gốc: thay cho cảnh 3D khi chưa nạp xong hoặc ở chế độ tĩnh */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="gt-poster"
        src="/images/gioi-thieu/poster.jpg"
        srcSet="/images/gioi-thieu/poster-sm.jpg 1200w, /images/gioi-thieu/poster.jpg 1456w"
        sizes="100vw"
        width={1456}
        height={819}
        alt="Phối cảnh trụ sở Tòa án nhân dân Khu vực 1 TP.HCM"
        {...({ fetchpriority: "high" } as object)} /* chữ thường: chạy được cả React 18 lẫn 19 */
        decoding="async"
      />
      <div ref={stage} className="gt-stage">
        <div className="gt-scene gt-scene--a">
          <div className="gt-scene__main">
            <p className="gt-kicker"><span aria-hidden />{kicker}</p>
            <h1 className="gt-h1">
              {title.map((t, i) => <span key={t} className="gt-t" style={{ "--i": i } as React.CSSProperties}>{t}{i < title.length - 1 ? " " : ""}</span>)}
            </h1>
          </div>
          <div className="gt-scene__side">
            <p className="gt-sub">{sub}</p>
            {slogan && <p className="gt-slogan">{slogan}</p>}
            <a href={`#${CHAPTERS[1].id}`} className="gt-cue" onClick={(e) => { e.preventDefault(); goToChapter(CHAPTERS[1].id); }}>Cuộn để tiến vào <i aria-hidden /></a>
          </div>
        </div>

        <div className="gt-scene gt-scene--b">
          <p className="gt-kicker"><span aria-hidden />Giới thiệu chung</p>
          <p className="gt-lead">{lead}</p>
        </div>

        <dl className="gt-scene gt-scene--c gt-stats">
          {stats.map((s) => {
            const numeric = /^\d+$/.test(s.n);
            return (
              <div key={s.l} className="gt-stat">
                <dt>{numeric ? <span data-gt-count={Number(s.n)} data-pad={s.n.startsWith("0") ? s.n.length : 0}>{s.n}</span> : s.n}</dt>
                <dd>{s.l}</dd>
              </div>
            );
          })}
        </dl>

        <p className="gt-hint" aria-hidden><b>3D</b> Rê chuột để đổi góc nhìn · cuộn để tiến vào</p>
      </div>
    </section>
  );
}