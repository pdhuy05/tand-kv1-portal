"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { IconClock, IconPhone, IconPin } from "@/app/gioi-thieu/_ui/Icons";
import { useReveal } from "./use-reveal";
import "./reception.css";

const DAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;
type Hours = { open: boolean[]; ranges: { label: string; a: number; b: number }[]; lo: number; hi: number };

/**
 * Đọc chuỗi giờ làm việc trong config (vd. "Thứ 2 – Thứ 6, 7h30–11h30 và 13h00–17h00 …") thành dữ liệu để vẽ biểu đồ.
 * Không tự đặt giờ nào: mọi con số lấy từ chính chuỗi đó. Đọc không được thì trả null và chỉ hiện chữ.
 */
function parseHours(t: string): Hours | null {
  const d = t.match(/Thứ\s*(\d)\s*[–—-]\s*Thứ\s*(\d)/i);
  const ranges = [...t.matchAll(/(\d{1,2})h(\d{2})?\s*[–—-]\s*(\d{1,2})h(\d{2})?/g)]
    .map((m) => ({ label: m[0].replace(/\s*[–—-]\s*/, "–"), a: +m[1] * 60 + +(m[2] ?? 0), b: +m[3] * 60 + +(m[4] ?? 0) }))
    .filter((r) => r.b > r.a);
  if (!d || ranges.length === 0) return null;
  const from = Number(d[1]) - 2, to = Number(d[2]) - 2;
  if (from < 0 || to > 6 || to < from) return null;
  return {
    open: DAYS.map((_, i) => i >= from && i <= to),
    ranges,
    lo: Math.floor((Math.min(...ranges.map((r) => r.a)) - 45) / 60) * 60,
    hi: Math.ceil((Math.max(...ranges.map((r) => r.b)) + 45) / 60) * 60,
  };
}

/** Biểu đồ tuần + trục giờ: chỉ minh họa cho chuỗi giờ làm việc ngay bên trên (aria-hidden). */
function Week({ h, today }: { h: Hours; today: number | null }) {
  const span = h.hi - h.lo, pct = (m: number) => `${(((m - h.lo) / span) * 100).toFixed(2)}%`;
  const ticks = Array.from({ length: span / 60 + 1 }, (_, i) => h.lo / 60 + i);
  return (
    <div className="gt-rc__week" aria-hidden>
      <ol className="gt-rc__days">
        {DAYS.map((d, i) => <li key={d} data-open={h.open[i]} data-today={today === i}>{d}</li>)}
      </ol>
      <div className="gt-rc__axis">
        {ticks.map((t) => <i key={t} style={{ left: pct(t * 60) }} data-major={t % 2 === 0}>{t % 2 === 0 ? `${t}h` : ""}</i>)}
        {h.ranges.map((r) => <b key={r.label} style={{ left: pct(r.a), width: `calc(${pct(r.b)} - ${pct(r.a)})` }}><span>{r.label}</span></b>)}
      </div>
    </div>
  );
}

/**
 * Điểm xuất phát của chương: "vé tiếp nhận". Cuống bên trái có ghim vị trí (đục lỗ như vé), thân vé có địa chỉ cỡ lớn,
 * điện thoại và giờ làm việc; kèm biểu đồ giờ làm việc vẽ từ chính chuỗi giờ trong config.
 */
export default function Reception({ addr, phones, hours }: { addr: string; phones: string[]; hours: string }) {
  const [ref, phase] = useReveal<HTMLElement>(0.2);
  const [today, setToday] = useState<number | null>(null);
  useEffect(() => { setToday((new Date().getDay() + 6) % 7); }, []); // sau khi dựng, tránh lệch giữa máy chủ và trình duyệt
  const parts = addr.split(/,\s*/);
  const h = parseHours(hours);
  const rv = (i: number) => ({ "--i": i }) as CSSProperties;

  return (
    <article className="gt-rc" ref={ref} data-phase={phase} data-reveal="up" aria-label="Nơi tiếp nhận hồ sơ">
      <div className="gt-rc__stub" aria-hidden>
        <span className="gt-rc__pin"><IconPin width={26} height={26} /></span>
      </div>
      <div className="gt-rc__main">
        <p className="gt-rc__addr">
          {parts.map((s, i) => (
            <span key={i}><span className="gt-rc__seg"><span style={rv(i)}>{s}{i < parts.length - 1 ? "," : ""}</span></span>{" "}</span>
          ))}
        </p>
        <i className="gt-rc__line" aria-hidden />
        <div className="gt-rc__cols">
          <div className="gt-rc__col gt-rc__rv" style={rv(3)}>
            <small><IconPhone width={16} height={16} />Điện thoại</small>
            <p className="gt-rc__tel">{phones.map((p) => <a key={p} href={`tel:${p}`}>{p}</a>)}</p>
          </div>
          <div className="gt-rc__col gt-rc__rv" style={rv(4)}>
            <small><IconClock width={16} height={16} />Giờ làm việc</small>
            <p className="gt-rc__hours">{hours}</p>
            {h && <Week h={h} today={today} />}
          </div>
        </div>
      </div>
    </article>
  );
}