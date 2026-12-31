"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAdminKey } from "./AdminShell";
import ScrollEffects from "@/components/ScrollEffects";
import "./dashboard.css";

/* ------------------------------------------------------------------ */
/* Kiểu dữ liệu trả về từ /api/admin/dashboard (giữ nguyên API cũ)     */
/* ------------------------------------------------------------------ */
type Day = { date: string; scheduled: number; postponed: number };
type Upcoming = {
  _id: string; dateKey: string; time: string; roomLabel: string; caseNumber: string;
  caseTypeCode: string | null; title: string; judge: string; status: "scheduled" | "postponed";
  isOnline?: boolean; isRestricted?: boolean;
};
type Screen = { id: string; name: string; online: boolean; mode: "manual" | "auto"; slideMode: string; lastSeenAt: string | null; tabs: number; slides: number };
type Batch = { id: string; filename: string; mode: string; inserted: number; updated: number; deleted: number; errorRows: number; createdAt: string };
type Data = {
  serverNow: number;
  today: string;
  hearings: {
    total: number; today: number; next7: number; postponedUpcoming: number; trend5: number[];
    days: Day[]; types: { code: string; label: string; count: number }[]; upcoming: Upcoming[];
  };
  imports: Batch[];
  caseCategories: { total: number; active: number };
  sections: { total: number; active: number };
  postings: { total: number; active: number; pinned: number; expiringSoon: number; expired: number; trend5: number[] };
  bulletin: {
    categories: { total: number; active: number };
    cards: { total: number; active: number; trend5: number[] };
    perCategory: { key: string; label: string; active: boolean; count: number }[];
  };
  ticker: { total: number; active: number };
  screens: { total: number; online: number; items: Screen[] };
};

/* ------------------------------------------------------------------ */
/* Icon                                                                */
/* ------------------------------------------------------------------ */
const ICONS: Record<string, React.ReactNode> = {
  calendar: (<><rect x="2.75" y="4" width="14.5" height="13" rx="2.25" /><path d="M2.75 8h14.5M6.5 2.25v3M13.5 2.25v3" strokeLinecap="round" /></>),
  doc: (<><path d="M6 2.5h5.5L15.5 6.5V16a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z" strokeLinejoin="round" /><path d="M7 10h6M7 13h6" strokeLinecap="round" /></>),
  news: (<><rect x="3" y="3.5" width="14" height="13" rx="1.5" /><path d="M6 7h8M6 10h4M6 13h4M12 10h2v3h-2z" strokeLinecap="round" strokeLinejoin="round" /></>),
  tv: (<><rect x="2.5" y="4" width="15" height="10" rx="1.5" /><path d="M7 17h6M10 14v3" strokeLinecap="round" /></>),
  tag: <path d="M10.3 2.5H4A1.5 1.5 0 0 0 2.5 4v6.3a1.5 1.5 0 0 0 .44 1.06l8.7 8.7a1.5 1.5 0 0 0 2.12 0l6.3-6.3a1.5 1.5 0 0 0 0-2.12l-8.7-8.7a1.5 1.5 0 0 0-1.06-.44Z M6.5 6.5h.01" strokeLinecap="round" strokeLinejoin="round" />,
  upload: <path d="M10 13V3M6 6.5 10 2.5l4 4M3.5 13v2.5A2 2 0 0 0 5.5 17.5h9a2 2 0 0 0 2-2V13" strokeLinecap="round" strokeLinejoin="round" />,
  layout: (<><rect x="2.5" y="3.5" width="15" height="13" rx="2" /><path d="M2.5 8h15M7.5 8v8.5" strokeLinejoin="round" /></>),
  ticker: <path d="M2.5 10h4l2-4 3 8 2-4h4M17.5 10h0" strokeLinecap="round" strokeLinejoin="round" />,
  arrow: <path d="M8 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />,
  refresh: <path d="M16.5 10a6.5 6.5 0 1 1-2-4.7M16.5 3.5v3.3h-3.3" strokeLinecap="round" strokeLinejoin="round" />,
  spark: <path d="M10 2.5l1.6 4.4 4.4 1.6-4.4 1.6L10 14.5l-1.6-4.4L4 8.5l4.4-1.6L10 2.5ZM15.5 13.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z" strokeLinejoin="round" />,
  alert: (<><path d="M10 3 2.5 16.5h15L10 3Z" strokeLinejoin="round" /><path d="M10 8v4M10 14.5h.01" strokeLinecap="round" /></>),
  check: (<><circle cx="10" cy="10" r="7.5" /><path d="m6.8 10.2 2.2 2.2 4.2-4.6" strokeLinecap="round" strokeLinejoin="round" /></>),
  external: <path d="M8 12 16 4M9.5 4H16v6.5M15 11v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" strokeLinecap="round" strokeLinejoin="round" />,
  chart: <path d="M3 16.5h14M5.5 13V9M10 13V4.5M14.5 13v-6" strokeLinecap="round" />,
  pulse: <path d="M2 10h3.5l2-5.5 3 11 2-5.5H18" strokeLinecap="round" strokeLinejoin="round" />,
  pie: (<><path d="M10 2.5V10h7.5A7.5 7.5 0 0 0 10 2.5Z" strokeLinejoin="round" /><path d="M8.5 4A7.5 7.5 0 1 0 16 11.5" strokeLinecap="round" /></>),
};
function Icon({ name, className = "h-4 w-4" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} className={className} aria-hidden>
      {ICONS[name]}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* Tiện ích                                                            */
/* ------------------------------------------------------------------ */
const TZ = "Asia/Ho_Chi_Minh";
const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const dow = (key: string) => WEEKDAY[new Date(`${key}T00:00:00Z`).getUTCDay()];
const ddmm = (key: string) => key.slice(8, 10) + "/" + key.slice(5, 7);
const ddmmyyyy = (key: string) => key.split("-").reverse().join("/");
const fmtDateTime = (v: string | number) =>
  new Date(v).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
const ago = (iso: string | null, nowMs: number) => {
  if (!iso) return "chưa từng kết nối";
  const s = Math.max(0, Math.round((nowMs - new Date(iso).getTime()) / 1000));
  if (s < 60) return `${s} giây trước`;
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  return `${Math.floor(s / 86400)} ngày trước`;
};
const pctOf = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);
const PAL = ["#111111", "#cc0000", "#525252", "#8a8a85", "#b8b8b2", "#d9d9d3"];
const dl = (ms: number) => ({ "--d": `${ms}ms` }) as React.CSSProperties;

/** Đường cong mượt (Catmull-Rom → Bézier) đi qua các điểm. */
function smooth(pts: { x: number; y: number }[]) {
  if (pts.length < 2) return "";
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += `C${p1.x + (p2.x - p0.x) / 6},${p1.y + (p2.y - p0.y) / 6} ${p2.x - (p3.x - p1.x) / 6},${p2.y - (p3.y - p1.y) / 6} ${p2.x},${p2.y}`;
  }
  return d;
}

/* ------------------------------------------------------------------ */
/* Hook hiệu ứng: hiện khi cuộn tới (chạy một lần) + số đếm chạy       */
/* ------------------------------------------------------------------ */
const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function useInView<T extends HTMLElement>(threshold = 0.2) {
  const ref = useRef<T>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined" || reduceMotion()) { setOn(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return [ref, on] as const;
}

/** Bọc biểu đồ: các phần tử con có class "a" chỉ chạy hoạt ảnh sau khi khối này vào khung nhìn. */
function Play({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const [ref, on] = useInView<HTMLDivElement>(0.2);
  return <div ref={ref} data-play={on} className={className}>{children}</div>;
}

function Count({ to, dec = 0, suffix = "", className }: { to: number; dec?: number; suffix?: string; className?: string }) {
  const [ref, on] = useInView<HTMLSpanElement>(0.2);
  const [v, setV] = useState(0);
  const cur = useRef(0);
  useEffect(() => {
    if (!on) return;
    if (reduceMotion()) { cur.current = to; setV(to); return; }
    const from = cur.current, t0 = performance.now();
    let raf = 0;
    const tick = (n: number) => {
      const k = Math.min(1, (n - t0) / 1300);
      cur.current = from + (to - from) * (1 - Math.pow(1 - k, 3));
      setV(cur.current);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, on]);
  const txt = dec ? v.toFixed(dec).replace(".", ",") : Math.round(v).toLocaleString("vi-VN");
  return <span ref={ref} className={className}>{txt}{suffix}</span>;
}

/** Khối hiện theo cuộn trang: dùng ScrollEffects (data-reveal), cuộn lên/xuống đều chạy. */
function Reveal({ children, className = "", kind = "up", delay = 0 }: { children: React.ReactNode; className?: string; kind?: "up" | "left" | "right" | "scale"; delay?: number }) {
  return <div data-reveal={kind} style={dl(delay)} className={className}>{children}</div>;
}

/* ------------------------------------------------------------------ */
/* Thành phần nhỏ                                                      */
/* ------------------------------------------------------------------ */
function Pill({ tone, children }: { tone: "ok" | "warn" | "bad" | "mut"; children: React.ReactNode }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}
function Skel({ h = 200 }: { h?: number }) {
  return <div className="skel w-full" style={{ height: h }} />;
}
function CardHead({ icon, title, sub, right }: { icon: string; title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2">
      <div className="flex items-center gap-3">
        <span className="chip">
          <Icon name={icon} className="h-[18px] w-[18px] text-white" />
        </span>
        <div>
          <h2 className="h2">{title}</h2>
          {sub && <p className="sub">{sub}</p>}
        </div>
      </div>
      {right}
    </div>
  );
}

/** Sparkline dạng vùng, vẽ nét khi cuộn tới. */
function SparkArea({ values, color = "#111111", id }: { values: number[]; color?: string; id: string }) {
  const max = Math.max(...values, 1);
  const n = values.length;
  const pts = values.map((v, i) => ({ x: (i * 100) / Math.max(1, n - 1), y: 32 - (v / max) * 26 }));
  const line = smooth(pts);
  return (
    <Play>
      <svg viewBox="0 0 100 36" className="h-10 w-full overflow-visible" aria-hidden>
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={color} stopOpacity=".38" />
            <stop offset="1" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        <path className="a fade" d={`${line}L100,36L0,36Z`} fill={`url(#${id})`} style={{ animationDelay: ".5s" }} />
        <path className="a draw" d={line} pathLength={1} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
        <circle className="a fade" cx={pts[n - 1].x} cy={pts[n - 1].y} r="2.6" fill={color} style={{ animationDelay: "1.2s" }} />
      </svg>
    </Play>
  );
}

function Kpi({ tone, title, icon, value, spark, foot, href, delay }: { tone: string; title: string; icon: string; value: React.ReactNode; spark: React.ReactNode; foot: React.ReactNode; href: string; delay: number }) {
  return (
    <Reveal delay={delay}>
      <Link href={href} className={`kpi ${tone} lift block p-5`}>
        <div className="relative z-10 flex items-start justify-between gap-2">
          <p className="kpi-t">{title}</p>
          <span className="kpi-i"><Icon name={icon} className="h-[18px] w-[18px]" /></span>
        </div>
        <div className="relative z-10 mt-4 flex items-end justify-between gap-3">
          <p className="font-serif text-5xl font-black leading-none">{value}</p>
          <div className="w-24 shrink-0">{spark}</div>
        </div>
        <p className="kpi-f relative z-10">{foot}</p>
      </Link>
    </Reveal>
  );
}

/* ------------------------------------------------------------------ */
/* Biểu đồ lịch xét xử 14 ngày: cột chồng ↔ đường cong                 */
/* ------------------------------------------------------------------ */
function HearingChart({ days, today }: { days: Day[]; today: string }) {
  const [mode, setMode] = useState<"bar" | "line">("bar");
  const [hover, setHover] = useState<number | null>(null);
  const W = 720, H = 280, L = 34, R = 10, T = 16, B = 40;
  const pw = W - L - R, ph = H - T - B, n = days.length;
  const sums = days.map((d) => d.scheduled + d.postponed);
  const top = Math.max(4, Math.ceil(Math.max(...sums, 0) / 4) * 4);
  const slot = pw / n;
  const cx = (i: number) => L + slot * i + slot / 2;
  const y = (v: number) => T + ph - (v / top) * ph;
  const total = sums.reduce((a, b) => a + b, 0);
  const post = days.reduce((a, d) => a + d.postponed, 0);
  const avg = total / n;
  const peak = Math.max(...sums, 0);
  const peakI = sums.indexOf(peak);
  const line = smooth(sums.map((s, i) => ({ x: cx(i), y: y(s) })));
  const linePost = smooth(days.map((d, i) => ({ x: cx(i), y: y(d.postponed) })));
  const stats = [
    { l: "Tổng 14 ngày", v: <Count to={total} />, c: "#111111" },
    { l: "Trung bình/ngày", v: <Count to={avg} dec={1} />, c: "#525252" },
    { l: "Cao điểm", v: peak ? `${peak} · ${dow(days[peakI].date)} ${ddmm(days[peakI].date)}` : "—", c: "#111111" },
    { l: "Tỉ lệ hoãn", v: <Count to={pctOf(post, total)} suffix="%" />, c: "#cc0000" },
  ];
  const hv = hover === null ? null : days[hover];

  return (
    <div className="mt-5">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.l} className="px-3 py-2.5" style={{ background: "#eeeeea", borderLeft: `3px solid ${s.c}` }}>
            <p className="text-[11px] font-semibold mut">{s.l}</p>
            <p className="font-serif text-lg font-black leading-tight" style={{ color: s.c }}>{s.v}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 flex items-center justify-between">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs mut">
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5" style={{ background: "#111111" }} /> Theo lịch</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5" style={{ background: "#cc0000" }} /> Hoãn</span>
          <span className="flex items-center gap-1.5"><i className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: "#525252" }} /> Trung bình</span>
        </div>
        <div className="seg">
          <button className={mode === "bar" ? "on" : ""} onClick={() => setMode("bar")}>Cột</button>
          <button className={mode === "line" ? "on" : ""} onClick={() => setMode("line")}>Đường</button>
        </div>
      </div>

      <Play className="relative mt-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Biểu đồ số phiên xét xử 14 ngày">
          <defs>
            <linearGradient id="hcSch" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b2b2b" /><stop offset="1" stopColor="#111111" /></linearGradient>
            <linearGradient id="hcPos" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e11d1d" /><stop offset="1" stopColor="#cc0000" /></linearGradient>
            <linearGradient id="hcArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#111111" stopOpacity=".18" /><stop offset="1" stopColor="#111111" stopOpacity="0" /></linearGradient>
          </defs>
          {[0, 0.25, 0.5, 0.75, 1].map((g) => (
            <g key={g}>
              <line x1={L} x2={W - R} y1={y(top * g)} y2={y(top * g)} stroke="#e5e5e0" strokeDasharray={g === 0 ? undefined : "3 4"} />
              <text x={L - 8} y={y(top * g) + 3.5} textAnchor="end" fontSize="10" fill="#8a8a85">{Math.round(top * g)}</text>
            </g>
          ))}
          {days.map((d, i) => d.date === today && (
            <rect key="today" x={L + slot * i + 2} y={T - 6} width={slot - 4} height={ph + 6} fill="#cc0000" opacity=".06" />
          ))}

          {mode === "bar" ? days.map((d, i) => {
            const bw = Math.min(26, slot - 10), x = cx(i) - bw / 2;
            const hS = (d.scheduled / top) * ph, hP = (d.postponed / top) * ph;
            return (
              <g key={d.date} opacity={hover !== null && hover !== i ? 0.45 : 1} style={{ transition: "opacity .2s" }}>
                {d.scheduled > 0 && <rect className="a gy" x={x} y={y(0) - hS} width={bw} height={hS} fill="url(#hcSch)" style={{ animationDelay: `${i * 45}ms` }} />}
                {d.postponed > 0 && <rect className="a gy" x={x} y={y(0) - hS - hP} width={bw} height={hP} fill="url(#hcPos)" style={{ animationDelay: `${i * 45 + 120}ms` }} />}
              </g>
            );
          }) : (
            <g>
              <path className="a fade" d={`${line}L${cx(n - 1)},${y(0)}L${cx(0)},${y(0)}Z`} fill="url(#hcArea)" />
              <path className="a draw" d={line} pathLength={1} fill="none" stroke="#111111" strokeWidth="2.5" strokeLinecap="round" />
              <path className="a draw" d={linePost} pathLength={1} fill="none" stroke="#cc0000" strokeWidth="2" strokeLinecap="round" style={{ animationDelay: ".3s" }} />
              {sums.map((s, i) => (
                <circle key={i} className="a fade" cx={cx(i)} cy={y(s)} r={hover === i ? 6 : 3.5} fill="#fff" stroke="#111111" strokeWidth="2.5" style={{ animationDelay: `${600 + i * 40}ms`, transition: "r .15s" }} />
              ))}
            </g>
          )}

          <line x1={L} x2={W - R} y1={y(avg)} y2={y(avg)} stroke="#525252" strokeWidth="1.2" strokeDasharray="6 5" />
          {days.map((d, i) => (
            <text key={d.date} x={cx(i)} textAnchor="middle" fontSize="10" fill={d.date === today ? "#cc0000" : "#8a8a85"} fontWeight={d.date === today ? 800 : 500}>
              <tspan x={cx(i)} y={H - 20}>{dow(d.date)}</tspan>
              <tspan x={cx(i)} y={H - 7}>{ddmm(d.date)}</tspan>
            </text>
          ))}
          {days.map((d, i) => (
            <rect key={`h${d.date}`} x={L + slot * i} y={T} width={slot} height={ph + B - 10} fill="transparent" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
          ))}
        </svg>
        {hv && hover !== null && (
          <div
            className="pointer-events-none absolute top-2 z-10 w-40 bg-[#f9f9f7] p-3 text-xs"
            style={{ left: `${(cx(hover) / W) * 100}%`, transform: `translateX(${hover > n - 4 ? "-105%" : "5%"})`, border: "1px solid #111111", boxShadow: "4px 4px 0 0 #111111" }}
          >
            <p className="text-[11px] font-bold mut">{dow(hv.date)} · {ddmmyyyy(hv.date)}</p>
            <p className="mt-1 flex justify-between"><span>Theo lịch</span><b>{hv.scheduled}</b></p>
            <p className="flex justify-between"><span>Hoãn</span><b style={{ color: "#cc0000" }}>{hv.postponed}</b></p>
            <p className="mt-1 flex justify-between border-t border-[#e5e5e0] pt-1"><span>Tổng</span><b>{hv.scheduled + hv.postponed}</b></p>
          </div>
        )}
      </Play>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Biểu đồ tròn cơ cấu loại án                                         */
/* ------------------------------------------------------------------ */
type Slice = { code: string; label: string; count: number; color: string };
function Donut({ items, total }: { items: Slice[]; total: number }) {
  const [hi, setHi] = useState<number | null>(null);
  let cum = 0;
  return (
    <Play className="mt-4 flex flex-col items-center gap-5">
      <div className="relative h-48 w-48">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label="Cơ cấu theo loại án">
          <circle cx="50" cy="50" r="38" fill="none" stroke="#e5e5e0" strokeWidth="14" />
          {items.map((s, i) => {
            const len = total ? (s.count / total) * 100 : 0;
            const seg = Math.max(0, len - (items.length > 1 ? 0.9 : 0));
            const off = -cum;
            cum += len;
            return (
              <circle key={s.code + i} className="a ring" cx="50" cy="50" r="38" fill="none" stroke={s.color} strokeWidth={hi === i ? 17 : 14} pathLength={100}
                onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)}
                style={{ strokeDasharray: `${seg} ${100 - seg}`, strokeDashoffset: off, opacity: hi !== null && hi !== i ? 0.35 : 1, animationDelay: `${i * 130}ms`, transition: "opacity .2s, stroke-width .2s" }} />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p className="font-serif text-4xl font-black leading-none"><Count to={hi !== null ? items[hi].count : total} /></p>
          <p className="mt-1 text-[11px] font-semibold mut">{hi !== null ? items[hi].code : "phiên"}</p>
        </div>
      </div>
      <ul className="w-full space-y-1.5">
        {items.map((s, i) => (
          <li key={s.code + i} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)}
            className="flex cursor-default items-center gap-2.5 px-2.5 py-1.5 text-sm transition-colors hover:bg-[#eeeeea]">
            <i className="h-3 w-3 shrink-0" style={{ background: s.color }} />
            <span className="min-w-0 flex-1 truncate"><b className="font-mono text-xs">{s.code}</b> <span className="mut">{s.label !== s.code ? s.label : ""}</span></span>
            <span className="font-mono text-xs font-bold">{s.count}</span>
            <span className="w-9 text-right font-mono text-[11px] mut">{pctOf(s.count, total)}%</span>
          </li>
        ))}
      </ul>
    </Play>
  );
}

/* ------------------------------------------------------------------ */
/* Đồng hồ vòng (gauge)                                                */
/* ------------------------------------------------------------------ */
function Gauge({ id, label, pct, sub, c1, c2, icon }: { id: string; label: string; pct: number; sub: string; c1: string; c2: string; icon: string }) {
  return (
    <Play className="flex flex-col items-center text-center">
      <div className="relative h-28 w-28">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
          <defs><linearGradient id={id} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor={c1} /><stop offset="1" stopColor={c2} /></linearGradient></defs>
          <circle cx="50" cy="50" r="40" fill="none" stroke="#e5e5e0" strokeWidth="10" />
          <circle className="a ring" cx="50" cy="50" r="40" fill="none" stroke={`url(#${id})`} strokeWidth="10" strokeLinecap="butt" pathLength={100} style={{ strokeDasharray: `${pct} 100` }} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <Icon name={icon} className="h-4 w-4" />
          <p className="font-serif text-xl font-black leading-tight"><Count to={pct} suffix="%" /></p>
        </div>
      </div>
      <p className="mt-2 text-sm font-bold">{label}</p>
      <p className="text-xs mut">{sub}</p>
    </Play>
  );
}

/* ------------------------------------------------------------------ */
/* Phiên theo thứ trong tuần (tính từ 14 ngày): cột đứng trên nền kẻ ô    */
/* ------------------------------------------------------------------ */
function WeekdayChart({ days }: { days: Day[] }) {
  const order = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
  const sums = order.map((k) => days.filter((d) => dow(d.date) === k).reduce((a, d) => a + d.scheduled + d.postponed, 0));
  const total = sums.reduce((a, b) => a + b, 0);
  const max = Math.max(...sums, 1);
  const best = sums.indexOf(Math.max(...sums));
  return (
    <div className="mt-4 flex flex-1 flex-col">
      <Play className="flex flex-1 flex-col">
        <div className="gridl relative flex min-h-[11rem] flex-1 gap-2 border-b border-[#111111]">
          {order.map((k, i) => {
            const hot = i === best && sums[i] > 0;
            const p = sums[i] ? Math.max(8, (sums[i] / max) * 78) : 0;
            return (
              <div key={k} className="relative flex-1">
                <span className="a fade absolute inset-x-0 text-center font-serif text-2xl font-black leading-none" style={{ bottom: `calc(${p}% + 8px)`, animationDelay: `${i * 70 + 500}ms`, color: hot ? "#cc0000" : sums[i] ? "#111111" : "#b8b8b2" }}>{sums[i]}</span>
                {sums[i] > 0
                  ? <div className={`a gy absolute inset-x-[18%] bottom-0 ${hot ? "hatch" : ""}`} style={{ height: `${p}%`, animationDelay: `${i * 70}ms`, background: hot ? "#cc0000" : "#111111" }} />
                  : <div className="absolute inset-x-[18%] bottom-0 border-t-2 border-dotted border-[#b8b8b2]" />}
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-7 gap-2 pt-2 text-center font-mono text-[10px] font-bold uppercase tracking-wider">
          {order.map((k, i) => <span key={k} className={i === best && sums[i] > 0 ? "text-[#cc0000]" : "mut"}>{k}</span>)}
        </div>
      </Play>
      <div className="mt-auto pt-4">
        <p className="border-t border-[#e5e5e0] pt-3 text-xs mut">
          {sums[best] > 0 ? <>Đông nhất <b className="text-[#cc0000]">{order[best]}</b> · {sums[best]} phiên, chiếm {pctOf(sums[best], total)}% tổng {total} phiên.</> : "Chưa có phiên nào trong khoảng này."}
        </p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Nội dung Bản tin: tổng + thanh chia tỉ lệ; menu trống gom thành thẻ nhỏ */
/* ------------------------------------------------------------------ */
const SHADES = ["#111111", "#cc0000", "#525252", "#8a8a85", "#b8b8b2", "#d9d9d3"];
function BulletinMix({ rows }: { rows: { key: string; label: string; active: boolean; count: number }[] }) {
  if (!rows.length) return <p className="mt-5 text-sm mut">Chưa có mục menu nào.</p>;
  const filled = rows.filter((r) => r.count > 0).sort((a, b) => b.count - a.count);
  const empty = rows.filter((r) => r.count === 0 && r.active);
  const total = filled.reduce((a, r) => a + r.count, 0);
  const activeMenus = rows.filter((r) => r.active).length;
  return (
    <Play className="mt-4 flex flex-1 flex-col">
      <div className="flex items-end gap-3">
        <p className="font-serif text-6xl font-black leading-none"><Count to={total} /></p>
        <p className="pb-1 text-xs leading-tight mut">thẻ đang hiển thị<br />trên {filled.length}/{activeMenus} menu</p>
      </div>
      {total > 0 && (
        <div className="mt-4 flex h-4 border border-[#111111]">
          {filled.map((r, i) => (
            <div key={r.key} title={`${r.label}: ${r.count}`} className="a gx h-full" style={{ width: `${(r.count / total) * 100}%`, background: SHADES[i % SHADES.length], borderRight: i < filled.length - 1 ? "1px solid #f9f9f7" : undefined, animationDelay: `${i * 120}ms` }} />
          ))}
        </div>
      )}
      <ul className="mt-4 space-y-2">
        {filled.slice(0, 5).map((r, i) => (
          <li key={r.key} className="flex items-center gap-2.5 text-sm">
            <i className="h-3 w-3 shrink-0" style={{ background: SHADES[i % SHADES.length] }} />
            <span className="min-w-0 flex-1 truncate font-semibold">{r.label}</span>
            <b className="font-mono text-xs">{r.count}</b>
            <span className="w-9 text-right font-mono text-[11px] mut">{pctOf(r.count, total)}%</span>
          </li>
        ))}
        {filled.length === 0 && <li className="text-sm mut">Chưa có thẻ nào đang hiển thị.</li>}
      </ul>
      {empty.length > 0 && (
        <div className="mt-auto pt-4">
          <div className="border-t border-[#e5e5e0] pt-3">
            <p className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest mut">Chưa có nội dung · {empty.length} menu</p>
            <div className="flex flex-wrap gap-1.5">
              {empty.slice(0, 5).map((r) => <span key={r.key} className="border border-dashed border-[#8a8a85] px-2 py-0.5 text-[11px] mut">{r.label}</span>)}
              {empty.length > 5 && <span className="px-1 py-0.5 text-[11px] font-bold mut">+{empty.length - 5}</span>}
            </div>
          </div>
        </div>
      )}
    </Play>
  );
}

/* ------------------------------------------------------------------ */
/* Tình trạng bài niêm yết: số lớn + thanh chồng + 4 ô                  */
/* ------------------------------------------------------------------ */
function PostingHealth({ p }: { p: Data["postings"] }) {
  const tiles = [
    { l: "Đang hiển thị", v: Math.max(0, p.active - p.expiringSoon), c: "#15803d" },
    { l: "Sắp hết hạn (≤ 7 ngày)", v: p.expiringSoon, c: "#d97706" },
    { l: "Quá hạn còn bật", v: p.expired, c: "#cc0000" },
    { l: "Đang tắt", v: Math.max(0, p.total - p.active - p.expired), c: "#8a8a85" },
  ];
  return (
    <Play className="mt-4 flex flex-1 flex-col">
      <div className="flex items-end gap-3">
        <p className="font-serif text-6xl font-black leading-none"><Count to={p.active} /></p>
        <p className="pb-1 text-xs leading-tight mut">bài đang hiển thị<br />trên tổng {p.total} bài</p>
      </div>
      <div className="mt-4 flex h-4 border border-[#111111] bg-[#e5e5e0]">
        {tiles.map((t, i) => t.v > 0 && (
          <div key={t.l} title={`${t.l}: ${t.v}`} className="a gx h-full" style={{ width: `${(t.v / Math.max(1, p.total)) * 100}%`, background: t.c, animationDelay: `${i * 120}ms` }} />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {tiles.map((t) => (
          <div key={t.l} className="border border-[#e5e5e0] p-2.5" style={{ borderTop: `3px solid ${t.v > 0 ? t.c : "#d9d9d3"}` }}>
            <p className={`font-serif text-2xl font-black leading-none ${t.v > 0 ? "" : "text-[#b8b8b2]"}`}>{t.v}</p>
            <p className="mt-1 text-[11px] leading-tight mut">{t.l}</p>
          </div>
        ))}
      </div>
      <div className="mt-auto pt-4">
        <div className="flex items-center justify-between gap-3 border-t border-[#e5e5e0] pt-3">
          <div>
            <p className="font-mono text-[10px] font-bold uppercase tracking-widest mut">Đăng mới 5 tuần</p>
            <p className="text-xs"><b>{p.pinned}</b> bài đang ghim</p>
          </div>
          <div className="w-24"><SparkArea values={p.trend5} color="#111111" id="spPost" /></div>
        </div>
      </div>
    </Play>
  );
}

/* ------------------------------------------------------------------ */
/* Cần chú ý: bảng cảnh báo có mức độ + thanh điểm sức khỏe             */
/* ------------------------------------------------------------------ */
type AlertItem = { tone: "warn" | "bad"; text: string; href: string };
function AlertsList({ alerts, score, label }: { alerts: AlertItem[]; score: number; label: string }) {
  const barColor = score >= 70 ? "#15803d" : score >= 50 ? "#d97706" : "#cc0000";
  return (
    <div className="mt-4 flex flex-1 flex-col">
      {alerts.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center border border-dashed border-[#8a8a85] px-4 py-8 text-center">
          <Icon name="check" className="h-9 w-9 text-green-700" />
          <p className="mt-2 font-serif text-lg font-black">Mọi thứ đang ổn</p>
          <p className="text-xs mut">Không có mục nào cần xử lý.</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {alerts.map((a, i) => (
            <li key={a.text}>
              <Link href={a.href} className="group flex items-stretch border border-[#e5e5e0] bg-[#f9f9f7] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#111111] hover:shadow-[3px_3px_0_0_#111111]">
                <span className="w-1.5 shrink-0" style={{ background: a.tone === "bad" ? "#cc0000" : "#d97706" }} />
                <span className="flex flex-1 items-start gap-3 p-3">
                  <span className="font-mono text-[11px] font-bold mut">{String(i + 1).padStart(2, "0")}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-mono text-[10px] font-bold uppercase tracking-wider" style={{ color: a.tone === "bad" ? "#cc0000" : "#b45309" }}>{a.tone === "bad" ? "Cần xử lý" : "Lưu ý"}</span>
                    <span className="block text-sm leading-snug">{a.text}</span>
                  </span>
                  <Icon name="arrow" className="mt-1 h-4 w-4 shrink-0 mut transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-auto pt-4">
        <div className="border-t border-[#e5e5e0] pt-3">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-mono text-[10px] font-bold uppercase tracking-widest mut">Sức khỏe hệ thống</span>
            <span><b className="font-serif text-base">{score}</b><span className="mut">/100 · {label}</span></span>
          </div>
          <Play className="mt-2 h-2 bg-[#e5e5e0]"><div className="a gx h-full" style={{ width: `${score}%`, background: barColor }} /></Play>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Màn hình TV: mỗi TV là một khung màn hình thu nhỏ có đèn trạng thái    */
/* ------------------------------------------------------------------ */
function TvList({ screens: rawScreens, now }: { screens: Screen[]; now: number }) {
  // Đang chạy lên đầu, sau đó tới máy mới báo cáo gần nhất; máy mất kết nối lâu nằm cuối.
  const screens = [...rawScreens].sort(
    (a, b) => Number(b.online) - Number(a.online) || (b.lastSeenAt ? new Date(b.lastSeenAt).getTime() : 0) - (a.lastSeenAt ? new Date(a.lastSeenAt).getTime() : 0),
  );
  return (
    <div className="mt-4 flex min-h-0 flex-1 flex-col">
      {/* Giới hạn chiều cao: nhiều TV thì cuộn trong khung, không kéo dài cả hàng thẻ bên dưới. */}
      <ul className="max-h-[26rem] min-h-0 space-y-2.5 overflow-y-auto overscroll-contain pr-1 [scrollbar-width:thin]">
        {screens.map((s) => (
          <li key={s.id} className="flex items-center gap-3.5 border p-3" style={{ borderColor: s.online ? "#111111" : "#d9d9d3", background: s.online ? "#f9f9f7" : "#f3f3f0" }}>
            <svg viewBox="0 0 64 52" className="h-12 w-14 shrink-0" aria-hidden>
              <rect x="2" y="2" width="60" height="38" fill={s.online ? "#111111" : "#f9f9f7"} stroke={s.online ? "#111111" : "#b8b8b2"} strokeWidth="2" />
              {s.online ? (
                <>
                  <rect x="8" y="9" width="24" height="3" fill="#f9f9f7" opacity=".85" />
                  <rect x="8" y="16" width="38" height="2" fill="#f9f9f7" opacity=".4" />
                  <rect x="8" y="21" width="32" height="2" fill="#f9f9f7" opacity=".4" />
                  <rect x="8" y="26" width="36" height="2" fill="#f9f9f7" opacity=".4" />
                  <circle className="live" cx="55" cy="8" r="2.6" fill="#22c55e" />
                </>
              ) : (
                <>
                  <path d="M2 2 62 40M62 2 2 40" stroke="#d9d9d3" strokeWidth="1.5" />
                  <circle cx="55" cy="8" r="2.6" fill="#b8b8b2" />
                </>
              )}
              <path d="M22 47h20M32 40v7" stroke={s.online ? "#111111" : "#b8b8b2"} strokeWidth="2" />
            </svg>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-sm font-bold">{s.name}</p>
                <Pill tone={s.online ? "ok" : "mut"}>{s.online ? "Chạy" : "Ngoại tuyến"}</Pill>
              </div>
              <p className="mt-0.5 text-xs mut">
                {s.slideMode === "only" ? "Chỉ trình chiếu" : s.mode === "auto" ? "Tự chuyển" : "Đứng yên"} · {s.tabs || "tất cả"} tab{s.slides ? ` · ${s.slides} hình nền` : ""}
              </p>
              <p className="font-mono text-[11px]" style={{ color: s.online ? "#525252" : "#cc0000" }}>
                {s.online ? "Báo cáo" : "Mất kết nối"} · {ago(s.lastSeenAt, now)}
              </p>
            </div>
          </li>
        ))}
        {screens.length === 0 && <li className="border border-dashed border-[#8a8a85] p-4 text-sm mut">Chưa có màn hình nào.</li>}
      </ul>
      <div className="mt-auto pt-4">
        <p className="border-t border-[#e5e5e0] pt-3 text-xs mut">Mở <span className="font-mono font-bold text-[#111111]">/ban-tin</span> trên TV để tự đăng ký màn hình mới.</p>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Nhập lịch gần đây: dòng thời gian, mỗi lần nhập có thanh tỉ lệ         */
/* ------------------------------------------------------------------ */
function ImportTimeline({ batches, now }: { batches: Batch[]; now: number }) {
  if (!batches.length) return <p className="mt-5 text-sm mut">Chưa có lần nhập nào.</p>;
  type K = "inserted" | "updated" | "deleted";
  const trio: { l: string; k: K; c: string }[] = [
    { l: "Thêm mới", k: "inserted", c: "#111111" }, { l: "Cập nhật", k: "updated", c: "#525252" }, { l: "Xóa", k: "deleted", c: "#cc0000" },
  ];
  const sum = (k: K) => batches.reduce((a, b) => a + (b[k] || 0), 0);
  const totalOf = (b: Batch) => b.inserted + b.updated + b.deleted;
  const max = Math.max(...batches.map(totalOf), 1);
  return (
    <Play className="mt-4 flex flex-1 flex-col">
      <div className="grid grid-cols-3 border border-[#111111]">
        {trio.map((t, i) => (
          <div key={t.k} className={`px-3 py-2.5 ${i ? "border-l border-[#111111]" : ""}`}>
            <p className="font-serif text-2xl font-black leading-none" style={{ color: t.c }}><Count to={sum(t.k)} /></p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase tracking-wider mut">{t.l}</p>
          </div>
        ))}
      </div>
      <ol className="relative mt-5 space-y-4 border-l border-[#111111] pl-5">
        {batches.slice(0, 4).map((b, i) => (
          <li key={b.id} className="relative">
            <span className="absolute -left-[26px] top-1 h-2.5 w-2.5 border-2" style={{ background: i === 0 ? "#cc0000" : "#f9f9f7", borderColor: i === 0 ? "#cc0000" : "#111111" }} />
            <p className="truncate text-sm font-bold" title={b.filename}>{b.filename}</p>
            <p className="font-mono text-[11px] mut">{fmtDateTime(b.createdAt)}{b.errorRows ? <b className="ml-2 text-[#cc0000]">{b.errorRows} dòng lỗi</b> : null}</p>
            <div className="mt-1.5 flex h-2 bg-[#e5e5e0]" style={{ width: `${Math.max(10, (totalOf(b) / max) * 100)}%` }}>
              {trio.map((t, j) => b[t.k] > 0 && (
                <div key={t.k} className="a gx h-full" style={{ width: `${(b[t.k] / totalOf(b)) * 100}%`, background: t.c, animationDelay: `${i * 100 + j * 60}ms` }} />
              ))}
            </div>
            <p className="mt-1 text-xs mut">+{b.inserted} thêm · {b.updated} cập nhật{b.deleted ? ` · ${b.deleted} xóa` : ""}</p>
          </li>
        ))}
      </ol>
      <div className="mt-auto pt-4">
        <p className="border-t border-[#e5e5e0] pt-3 text-xs mut">Lần nhập gần nhất {ago(batches[0].createdAt, now)} · hiển thị {Math.min(4, batches.length)}/{batches.length} lần gần đây</p>
      </div>
    </Play>
  );
}

/* ------------------------------------------------------------------ */
/* Trang tổng quan                                                     */
/* ------------------------------------------------------------------ */
export default function AdminHome() {
  const { key } = useAdminKey();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!key) return;
    setLoading(true);
    try {
      const res = await fetch("/api/admin/dashboard", { headers: { "x-admin-key": key }, cache: "no-store" });
      const text = await res.text();
      let json: (Data & { error?: string }) | null = null;
      try {
        json = JSON.parse(text);
      } catch {
        // Máy chủ trả về trang HTML (thường là 404): file API chưa đặt đúng chỗ hoặc máy chủ bị lỗi.
        throw new Error(
          res.status === 404
            ? "Không tìm thấy /api/admin/dashboard — file route.ts phải nằm ở src/app/api/admin/dashboard/route.ts."
            : `Máy chủ trả về lỗi ${res.status} (không phải JSON). Xem log ở terminal đang chạy npm run dev.`,
        );
      }
      if (!res.ok || !json) throw new Error(json?.error || "Không tải được số liệu.");
      setData(json);
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không tải được số liệu.");
    } finally {
      setLoading(false);
    }
  }, [key]);

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000); // tự làm mới mỗi phút để trạng thái TV luôn mới
    return () => clearInterval(t);
  }, [load]);

  /* Nhận xét nhanh: tính từ số liệu thật */
  const insights = useMemo(() => {
    if (!data) return [] as string[];
    const out: string[] = [];
    const sum = data.hearings.types.reduce((s, t) => s + t.count, 0);
    const top = data.hearings.types[0];
    if (top && sum > 0) out.push(`${top.label} chiếm ${pctOf(top.count, sum)}% số phiên trong 14 ngày quanh hôm nay.`);
    if (data.hearings.postponedUpcoming > 0) out.push(`Có ${data.hearings.postponedUpcoming} phiên đang ở trạng thái hoãn từ hôm nay trở đi.`);
    else if (data.hearings.next7 === 0) out.push("Chưa có phiên nào trong 7 ngày tới — có thể cần nhập file lịch mới.");
    return out.slice(0, 2);
  }, [data]);

  const alerts = useMemo(() => {
    if (!data) return [];
    const a: { tone: "warn" | "bad"; text: string; href: string }[] = [];
    const off = data.screens.total - data.screens.online;
    if (off > 0) a.push({ tone: "warn", text: `${off}/${data.screens.total} màn hình TV đang ngoại tuyến`, href: "/admin/ban-tin/man-hinh" });
    if (data.postings.expired > 0) a.push({ tone: "bad", text: `${data.postings.expired} bài niêm yết đã quá hạn nhưng vẫn bật`, href: "/admin/postings" });
    if (data.postings.expiringSoon > 0) a.push({ tone: "warn", text: `${data.postings.expiringSoon} bài niêm yết sắp hết hạn trong 7 ngày`, href: "/admin/postings" });
    if (data.ticker.active === 0) a.push({ tone: "warn", text: "Dải tin chạy ngang đang không có mục nào bật", href: "/admin/ticker" });
    const empty = data.bulletin.perCategory.filter((c) => c.active && c.count === 0);
    if (empty.length) a.push({ tone: "warn", text: `${empty.length} mục bản tin chưa có nội dung (${empty.slice(0, 2).map((c) => c.label).join(", ")}${empty.length > 2 ? "…" : ""})`, href: "/admin/ban-tin/card" });
    if (data.hearings.next7 === 0 && data.hearings.today === 0) a.push({ tone: "warn", text: "Không có phiên xét xử nào từ hôm nay đến 7 ngày tới", href: "/admin/import" });
    return a;
  }, [data]);

  /* Điểm "sức khỏe hệ thống": 100 trừ 15/cảnh báo nặng, 8/cảnh báo nhẹ */
  const health = useMemo(() => {
    const s = Math.max(0, 100 - alerts.reduce((a, x) => a + (x.tone === "bad" ? 15 : 8), 0));
    return { score: s, label: s >= 90 ? "Rất ổn định" : s >= 70 ? "Ổn định" : s >= 50 ? "Cần chú ý" : "Cần xử lý ngay" };
  }, [alerts]);

  const typeSlices = useMemo<Slice[]>(() => {
    if (!data) return [];
    const t = data.hearings.types;
    const head = t.slice(0, 5).map((x, i) => ({ ...x, color: PAL[i] }));
    const rest = t.slice(5).reduce((s, x) => s + x.count, 0);
    return rest ? [...head, { code: "Khác", label: `${t.length - 5} loại còn lại`, count: rest, color: PAL[5] }] : head;
  }, [data]);
  const typeColor = useMemo(() => new Map((data?.hearings.types || []).map((t, i) => [t.code, PAL[Math.min(i, 5)]] as [string, string])), [data]);

  const lastImport = data?.imports[0];
  const typeSum = data?.hearings.types.reduce((s, t) => s + t.count, 0) || 0;
  const loadingFirst = loading && !data;
  const dayDelta = data ? data.hearings.trend5[2] - data.hearings.trend5[1] : 0;

  const hour = data ? Number(new Date(data.serverNow).toLocaleString("en-GB", { hour: "numeric", hour12: false, timeZone: TZ })) % 24 : -1;
  const greet = hour < 0 ? "Xin chào" : hour < 11 ? "Chào buổi sáng" : hour < 14 ? "Chào buổi trưa" : hour < 18 ? "Chào buổi chiều" : "Chào buổi tối";
  const longDate = data ? new Date(data.serverNow).toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", timeZone: TZ }) : "";

  const gauges = data ? [
    { id: "gTv", label: "Màn hình TV", icon: "tv", c1: "#111111", c2: "#111111", pct: pctOf(data.screens.online, data.screens.total), sub: data.screens.total ? `${data.screens.online}/${data.screens.total} đang chạy` : "Chưa có màn hình" },
    { id: "gPost", label: "Bài niêm yết", icon: "doc", c1: "#111111", c2: "#111111", pct: pctOf(data.postings.active, data.postings.total), sub: `${data.postings.active}/${data.postings.total} đang hiển thị` },
    { id: "gSec", label: "Chuyên mục", icon: "layout", c1: "#111111", c2: "#111111", pct: pctOf(data.sections.active, data.sections.total), sub: `${data.sections.active}/${data.sections.total} đang bật` },
    { id: "gCat", label: "Loại án", icon: "tag", c1: "#111111", c2: "#111111", pct: pctOf(data.caseCategories.active, data.caseCategories.total), sub: `${data.caseCategories.active}/${data.caseCategories.total} đang bật` },
    { id: "gBul", label: "Bản tin có nội dung", icon: "news", c1: "#111111", c2: "#111111", pct: pctOf(data.bulletin.perCategory.filter((c) => c.active && c.count > 0).length, data.bulletin.perCategory.filter((c) => c.active).length), sub: `${data.bulletin.perCategory.filter((c) => c.active && c.count > 0).length}/${data.bulletin.perCategory.filter((c) => c.active).length} mục menu` },
    { id: "gTick", label: "Dải tin chạy", icon: "ticker", c1: "#111111", c2: "#111111", pct: pctOf(data.ticker.active, data.ticker.total), sub: `${data.ticker.active}/${data.ticker.total} mục bật` },
  ] : [];

  const groups = [
    {
      title: "Lịch xét xử",
      items: [
        { href: "/admin/import", icon: "upload", name: "Nhập lịch xét xử", stat: lastImport ? `Lần gần nhất ${new Date(lastImport.createdAt).toLocaleDateString("vi-VN")}` : "Chưa nhập lần nào" },
        { href: "/admin/categories", icon: "tag", name: "Loại án", stat: data ? `${data.caseCategories.active}/${data.caseCategories.total} đang bật` : "…" },
      ],
    },
    {
      title: "Trang chủ cổng thông tin",
      items: [
        { href: "/admin/sections", icon: "layout", name: "Chuyên mục trang chủ", stat: data ? `${data.sections.active}/${data.sections.total} đang bật` : "…" },
        { href: "/admin/postings", icon: "doc", name: "Bài niêm yết & thông báo", stat: data ? `${data.postings.active} đang hiển thị / ${data.postings.total}` : "…" },
        { href: "/admin/ticker", icon: "ticker", name: "Dải tin chạy ngang", stat: data ? `${data.ticker.active}/${data.ticker.total} mục đang bật` : "…" },
      ],
    },
    {
      title: "Bản tin hoạt động",
      items: [
        { href: "/admin/ban-tin/danh-muc", icon: "tag", name: "Menu bản tin", stat: data ? `${data.bulletin.categories.active}/${data.bulletin.categories.total} mục đang bật` : "…" },
        { href: "/admin/ban-tin/card", icon: "news", name: "Nội dung bản tin", stat: data ? `${data.bulletin.cards.active} thẻ đang hiển thị` : "…" },
        { href: "/admin/ban-tin/man-hinh", icon: "tv", name: "Màn hình TV", stat: data ? `${data.screens.online}/${data.screens.total} đang chạy` : "…" },
      ],
    },
  ];

  return (
    <main className="dash pb-10">
      <ScrollEffects />

      {/* ============ HERO ============ */}
      <Reveal kind="scale">
        <section className="hero p-6 sm:p-8">
          <span className="ghost ghost-t" data-parallax="0.18">TỔNG QUAN</span>

          <div className="relative z-10 flex flex-wrap items-center justify-between gap-6">
            <div className="min-w-0 max-w-2xl">
              <p className="inline-flex items-center gap-2 bg-white/15 px-3 py-1 text-xs font-bold tracking-wide">
                <i className="live h-2 w-2 bg-emerald-300" /> Quản trị · Tổng quan {data && <span className="font-mono font-medium opacity-80">· cập nhật {fmtDateTime(data.serverNow)}</span>}
              </p>
              <h1 className="mt-3 font-serif text-3xl font-black leading-tight sm:text-4xl">{greet}, quản trị viên</h1>
              <p className="mt-1.5 text-sm text-white/80">
                {longDate ? <span className="capitalize">{longDate}</span> : "Đang tải…"} — lịch xét xử, trang chủ cổng thông tin và Bản tin hoạt động gom về một chỗ.
              </p>
              <div className="mt-5 flex flex-wrap gap-2.5">
                <Link href="/admin/import" className="btn-glass btn-solid"><Icon name="upload" /> Nhập lịch xét xử</Link>
                <Link href="/admin/postings" className="btn-glass"><Icon name="doc" /> Đăng bài niêm yết</Link>
                <Link href="/" className="btn-glass"><Icon name="external" /> Cổng thông tin</Link>
                <button onClick={load} disabled={loading} className="btn-glass disabled:opacity-60">
                  <Icon name="refresh" className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Làm mới
                </button>
              </div>
            </div>

            <div className="flex items-center gap-4 bg-white/12 p-4 pr-6" style={{ border: "1px solid rgba(255,255,255,.25)" }}>
              <Play className="relative h-24 w-24 shrink-0">
                <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" aria-hidden>
                  <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="9" />
                  <circle className="a ring" cx="50" cy="50" r="42" fill="none" stroke="#f9f9f7" strokeWidth="9" strokeLinecap="butt" pathLength={100} style={{ strokeDasharray: `${data ? health.score : 0} 100` }} />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center font-serif text-3xl font-black">{data ? <Count to={health.score} /> : "…"}</div>
              </Play>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-white/70">Sức khỏe hệ thống</p>
                <p className="font-serif text-xl font-black">{data ? health.label : "Đang tính…"}</p>
                <p className="text-xs text-white/75">{data ? (alerts.length ? `${alerts.length} mục cần chú ý` : "Không có cảnh báo") : ""}</p>
              </div>
            </div>
          </div>
        </section>
      </Reveal>

      {error && (
        <div className="mt-4 border border-[#cc0000] bg-[#cc0000]/5 p-3 text-sm text-[#cc0000]" role="alert">{error}</div>
      )}

      {/* ============ 4 CHỈ SỐ CHÍNH ============ */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi tone="k-a" title="Phiên xét xử hôm nay" icon="calendar" href="/admin/import" delay={0}
          value={loadingFirst ? "…" : <Count to={data?.hearings.today ?? 0} />}
          spark={<SparkArea values={data?.hearings.trend5 || [0, 0, 0, 0, 0]} id="spK1" />}
          foot={data ? <>{dayDelta === 0 ? "Bằng hôm qua" : `${dayDelta > 0 ? "▲" : "▼"} ${Math.abs(dayDelta)} so với hôm qua`} · 7 ngày tới: <b>{data.hearings.next7}</b> · tổng {data.hearings.total.toLocaleString("vi-VN")}</> : "Đang tải…"} />
        <Kpi tone="k-b" title="Bài niêm yết hiển thị" icon="doc" href="/admin/postings" delay={90}
          value={loadingFirst ? "…" : <Count to={data?.postings.active ?? 0} />}
          spark={<SparkArea values={data?.postings.trend5 || [0, 0, 0, 0, 0]} id="spK2" />}
          foot={data ? <>+{data.postings.trend5[4]} tuần này · {data.postings.pinned} ghim · {data.sections.active} chuyên mục bật</> : "Đang tải…"} />
        <Kpi tone="k-c" title="Thẻ trong Bản tin" icon="news" href="/admin/ban-tin/card" delay={180}
          value={loadingFirst ? "…" : <Count to={data?.bulletin.cards.active ?? 0} />}
          spark={<SparkArea values={data?.bulletin.cards.trend5 || [0, 0, 0, 0, 0]} id="spK3" />}
          foot={data ? <>+{data.bulletin.cards.trend5[4]} tuần này · {data.bulletin.categories.active} mục menu đang bật</> : "Đang tải…"} />
        <Kpi tone="k-d" title="Màn hình TV trực tuyến" icon="tv" href="/admin/ban-tin/man-hinh" delay={270}
          value={data ? <><Count to={data.screens.online} /><span className="text-2xl opacity-70">/{data.screens.total}</span></> : "…"}
          spark={
            <div className="flex h-10 items-end justify-end gap-1" aria-hidden>
              {(data?.screens.items || []).slice(0, 8).map((s) => (
                <span key={s.id} title={s.name} className={`h-3 w-3 ${s.online ? "live bg-green-700" : "bg-neutral-300"}`} />
              ))}
            </div>
          }
          foot={data ? (data.screens.total - data.screens.online > 0 ? `${data.screens.total - data.screens.online} màn hình ngoại tuyến` : "Tất cả đang chạy") : "Đang tải…"} />
      </div>

      {/* ============ LỊCH XÉT XỬ + CƠ CẤU ============ */}
      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        <Reveal kind="left" className="lg:col-span-8">
          <section className="card h-full p-5 sm:p-6">
            <CardHead icon="chart" title="Lịch xét xử 14 ngày" sub="6 ngày trước đến 7 ngày tới · rê chuột để xem chi tiết"
              right={data && <Pill tone={data.hearings.postponedUpcoming ? "warn" : "ok"}>{data.hearings.postponedUpcoming} phiên hoãn</Pill>} />
            {data ? <HearingChart days={data.hearings.days} today={data.today} /> : <div className="mt-5"><Skel h={340} /></div>}
          </section>
        </Reveal>

        <Reveal kind="right" className="lg:col-span-4" delay={100}>
          <section className="card h-full p-5 sm:p-6">
            <CardHead icon="pie" title="Cơ cấu theo loại án" sub={`Trong cùng 14 ngày · ${typeSum} phiên`} />
            {insights.map((t) => (
              <div key={t} className="mt-3 flex items-center gap-2.5 bg-[#eeeeea] px-3 py-2.5">
                <Icon name="spark" className="h-4 w-4 shrink-0 text-[#cc0000]" />
                <p className="min-w-0 flex-1 text-xs leading-snug">{t}</p>
              </div>
            ))}
            {data ? (typeSum > 0 ? <Donut items={typeSlices} total={typeSum} /> : <p className="mt-5 text-sm mut">Chưa có phiên nào trong khoảng này.</p>) : <div className="mt-5"><Skel h={300} /></div>}
          </section>
        </Reveal>
      </div>

      {/* ============ SỨC KHỎE HỆ THỐNG: 6 ĐỒNG HỒ VÒNG ============ */}
      <Reveal className="mt-5">
        <section className="cap-5 sm:p-6">
          <CardHead icon="pulse" title="Mức độ sẵn sàng của từng hạng mục" sub="Tỉ lệ đang bật / đang hoạt động trên tổng số" />
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-3 xl:grid-cols-6">
            {data ? gauges.map((g) => <Gauge key={g.id} {...g} />) : Array.from({ length: 6 }, (_, i) => <Skel key={i} h={150} />)}
          </div>
        </section>
      </Reveal>

      {/* ============ 3 BIỂU ĐỒ PHÂN TÍCH ============ */}
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Reveal delay={0}>
          <section className="card flex h-full flex-col p-5 sm:p-6">
            <CardHead icon="calendar" title="Phiên theo thứ trong tuần" sub="Cộng dồn 14 ngày quanh hôm nay" />
            {data ? <WeekdayChart days={data.hearings.days} /> : <div className="mt-5"><Skel h={200} /></div>}
          </section>
        </Reveal>
        <Reveal delay={110}>
          <section className="card flex h-full flex-col p-5 sm:p-6">
            <CardHead icon="news" title="Nội dung Bản tin theo menu" sub="Số thẻ đang hiển thị ở từng mục" />
            {data ? <BulletinMix rows={data.bulletin.perCategory} /> : <div className="mt-5"><Skel h={200} /></div>}
          </section>
        </Reveal>
        <Reveal delay={220}>
          <section className="card flex h-full flex-col p-5 sm:p-6">
            <CardHead icon="doc" title="Tình trạng bài niêm yết" sub="Phân loại theo hạn hiển thị" />
            {data ? <PostingHealth p={data.postings} /> : <div className="mt-5"><Skel h={200} /></div>}
          </section>
        </Reveal>
      </div>

      {/* ============ CẦN CHÚ Ý · TV · NHẬP LỊCH ============ */}
      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Reveal delay={0}>
          <section className="card flex h-full flex-col p-5 sm:p-6">
            <CardHead icon="alert" title="Cần chú ý" sub={data ? (alerts.length ? `${alerts.length} mục cần xử lý` : "Không có cảnh báo") : undefined}
              right={data && alerts.length > 0 ? <span className="font-serif text-4xl font-black leading-none text-[#cc0000]">{alerts.length}</span> : undefined} />
            {data ? <AlertsList alerts={alerts} score={health.score} label={health.label} /> : <div className="mt-4"><Skel h={200} /></div>}
          </section>
        </Reveal>

        <Reveal delay={110}>
          <section className="card flex h-full flex-col p-5 sm:p-6">
            <CardHead icon="tv" title="Màn hình TV" sub={data ? `${data.screens.online}/${data.screens.total} đang trực tuyến` : undefined}
              right={<Link href="/admin/ban-tin/man-hinh" className="text-xs font-semibold text-[#111111] underline-offset-2 hover:underline">Quản lý</Link>} />
            {data ? <TvList screens={data.screens.items} now={data.serverNow} /> : <div className="mt-4"><Skel h={200} /></div>}
          </section>
        </Reveal>

        <Reveal delay={220}>
          <section className="card flex h-full flex-col p-5 sm:p-6">
            <CardHead icon="upload" title="Nhập lịch gần đây" sub="Các lần nhập file Excel lịch xét xử"
              right={<Link href="/admin/import" className="text-xs font-semibold text-[#111111] underline-offset-2 hover:underline">Nhập mới</Link>} />
            {data ? <ImportTimeline batches={data.imports} now={data.serverNow} /> : <div className="mt-4"><Skel h={200} /></div>}
          </section>
        </Reveal>
      </div>

      {/* ============ PHIÊN SẮP TỚI ============ */}
      <Reveal className="mt-5">
        <section className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 p-5 sm:px-6">
            <CardHead icon="calendar" title="Phiên xét xử sắp tới" sub="8 phiên gần nhất từ hôm nay" />
            <Link href="/" className="btn-ink">
              Xem trên cổng thông tin <Icon name="external" className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="dtable w-full min-w-[860px] text-left text-sm">
              <thead>
                <tr>{["Ngày", "Giờ", "Phòng", "Số hiệu", "Loại", "Hồ sơ", "Thẩm phán", "Trạng thái"].map((h) => <th key={h}>{h}</th>)}</tr>
              </thead>
              <tbody>
                {data?.hearings.upcoming.map((h) => {
                  const c = typeColor.get(h.caseTypeCode || "") || "#94a3b8";
                  return (
                    <tr key={h._id}>
                      <td className="whitespace-nowrap font-mono text-xs">{h.dateKey === data.today ? <b className="text-[#cc0000]">Hôm nay</b> : `${dow(h.dateKey)} ${ddmm(h.dateKey)}`}</td>
                      <td className="whitespace-nowrap font-mono text-xs font-bold">{h.time}</td>
                      <td className="whitespace-nowrap">{h.roomLabel}{h.isOnline ? <span className="ml-1.5 border border-[#c9c9c3] bg-[#eeeeea] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#525252]">trực tuyến</span> : null}</td>
                      <td className="whitespace-nowrap font-mono text-xs">{h.isRestricted ? "—" : h.caseNumber}</td>
                      <td><span className="border px-1.5 py-0.5 font-mono text-[10px] font-bold" style={{ borderColor: c, color: c === "#d9d9d3" || c === "#b8b8b2" ? "#525252" : c }}>{h.caseTypeCode || "—"}</span></td>
                      <td className="max-w-[260px] truncate font-semibold">{h.isRestricted ? "Vụ án không công khai" : h.title}</td>
                      <td className="whitespace-nowrap mut">{h.judge || "—"}</td>
                      <td><Pill tone={h.status === "postponed" ? "bad" : "ok"}>{h.status === "postponed" ? "Hoãn" : "Theo lịch"}</Pill></td>
                    </tr>
                  );
                })}
                {data && data.hearings.upcoming.length === 0 && (
                  <tr><td colSpan={8} className="px-4 py-8 text-center mut">Không có phiên nào từ hôm nay trở đi.</td></tr>
                )}
                {!data && <tr><td colSpan={8} className="p-4"><Skel h={160} /></td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </Reveal>

      {/* ============ TẤT CẢ TÍNH NĂNG ============ */}
      <Reveal className="mt-8">
        <h2 className="font-serif text-xl font-black">Tất cả tính năng</h2>
      </Reveal>
      <div className="mt-3 grid gap-6 lg:grid-cols-3">
        {groups.map((g, gi) => (
          <Reveal key={g.title} delay={gi * 110}>
            <div>
              <p className="mb-2.5 flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider mut">
                <i className="h-1.5 w-6 bg-[#cc0000]" /> {g.title}
              </p>
              <div className="space-y-2.5">
                {g.items.map((it) => (
                  <Link key={it.href} href={it.href} className="card lift group flex items-center gap-3 p-3.5">
                    <span className="chip">
                      <Icon name={it.icon} className="h-[18px] w-[18px] text-white" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold">{it.name}</span>
                      <span className="block truncate text-xs mut">{it.stat}</span>
                    </span>
                    <Icon name="arrow" className="h-4 w-4 shrink-0 mut transition-transform duration-200 group-hover:translate-x-1 group-hover:text-[#cc0000]" />
                  </Link>
                ))}
              </div>
            </div>
          </Reveal>
        ))}
      </div>
    </main>
  );
}