"use client";

import { createContext, memo, useCallback, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { site } from "@/config/site";
import { AdminDialogProvider } from "./AdminDialog";
import AiAssistant from "./AiAssistant";
import "./sidebar.css";

type Ctx = { key: string; clear: () => void };
const AdminKeyContext = createContext<Ctx>({ key: "", clear: () => {} });
/** Dùng trong các trang con /admin/* để lấy mật khẩu quản trị đã đăng nhập, khỏi hỏi lại. */
export const useAdminKey = () => useContext(AdminKeyContext);

// Đăng nhập giờ là PHIÊN (cookie HttpOnly do máy chủ cấp sau khi qua mật khẩu + OTP). Trình duyệt KHÔNG còn giữ mật khẩu.
// "session" chỉ là dấu để các trang vẫn gửi header x-admin-key (máy chủ đòi header này như một lớp chống CSRF);
// giá trị đó không có tác dụng xác thực, kẻ gian có biết cũng không làm được gì.
const SESSION_MARK = "session";
const LEGACY_STORAGE_KEY = "tand_admin_key"; // chỗ cũ từng lưu mật khẩu trong sessionStorage: dọn đi

type NavItem = { href: string; label: string; hint: string; icon: string };
type NavGroup = { id: string; title?: string; items: NavItem[] };

// Menu chia theo ĐÚNG phần của website mà mỗi trang quản trị điều khiển:
//   Lịch xét xử → trang tra cứu (/)   ·   Trang chủ & thông báo → thanh menu, bài niêm yết, băng chữ chạy
//   Bản tin hoạt động → trang /ban-tin và màn hình TV
// "Loại án" (bộ lọc lịch xét xử) và "Danh mục bản tin" (các tab của /ban-tin) là HAI thứ khác nhau,
// nên nằm ở hai nhóm khác nhau và đặt tên khác nhau để khỏi nhầm.
// Mỗi mục có mô tả ngắn (hint): hiện khi đang mở mục đó, trong ngăn kéo di động, hoặc khi rê chuột vào.
const NAV: NavGroup[] = [
  {
    id: "overview",
    items: [{ href: "/admin", label: "Tổng quan", hint: "Số liệu chung và hoạt động gần đây", icon: "home" }],
  },
  {
    id: "hearings",
    title: "Lịch xét xử",
    items: [
      { href: "/admin/import", label: "Nhập lịch xét xử", hint: "Tải file Excel lên để cập nhật lịch xét xử", icon: "upload" },
      { href: "/admin/categories", label: "Loại án", hint: "Quản lý bộ lọc loại án ở trang tra cứu", icon: "tag" },
    ],
  },
  {
    id: "portal",
    title: "Trang chủ & thông báo",
    items: [
      { href: "/admin/sections", label: "Menu & chuyên mục", hint: "Thêm, ẩn, sắp xếp các mục trên thanh menu trang chủ", icon: "layout" },
      { href: "/admin/postings", label: "Niêm yết & thông báo", hint: "Đăng bài và file PDF vào từng chuyên mục", icon: "doc" },
      { href: "/admin/ticker", label: "Băng chữ chạy", hint: "Dòng tin chạy ngang dưới thanh menu, gắn link từng mục", icon: "ticker" },
    ],
  },
  {
    id: "bulletin",
    title: "Bản tin hoạt động",
    items: [
      { href: "/admin/ban-tin/danh-muc", label: "Danh mục bản tin", hint: "Các mục ở thanh trái trang /ban-tin và bố cục từng mục", icon: "folder" },
      { href: "/admin/ban-tin/card", label: "Nội dung bản tin", hint: "Thêm ảnh, video, PDF vào từng danh mục", icon: "media" },
      { href: "/admin/ban-tin/bang-thong-tin", label: "Bảng thông tin", hint: "Hòa giải viên, thông tin Tòa án và biểu mẫu", icon: "people" },
      { href: "/admin/ban-tin/man-hinh", label: "Màn hình TV", hint: "Đặt tên TV, chọn danh mục hiển thị và thời gian tự chuyển", icon: "tv" },
    ],
  },
  {
    id: "system",
    title: "Hệ thống",
    items: [{ href: "/admin/nhat-ky", label: "Nhật ký quản trị", hint: "Ai đã làm gì, từ IP nào, lúc nào", icon: "doc" }],
  },
];
const FLAT_NAV = NAV.flatMap((g) => g.items.map((n) => ({ ...n, group: g.title })));
const SB_KEY = "tand_admin_sb"; // nhớ trạng thái thu gọn sidebar
const isActivePath = (pathname: string, href: string) =>
  href === "/admin" ? pathname === "/admin" : pathname === href || pathname.startsWith(href + "/");

function Icon({ name, className }: { name: string; className?: string }) {
  const paths: Record<string, React.ReactNode> = {
    home: <path d="M3 10.5 10 4l7 6.5M5 9v7h10V9" strokeLinecap="round" strokeLinejoin="round" />,
    upload: (
      <path
        d="M10 13V3M6 6.5 10 2.5l4 4M3.5 13v2.5A2 2 0 0 0 5.5 17.5h9a2 2 0 0 0 2-2V13"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
    tag: (
      <path
        d="M10.3 2.5H4A1.5 1.5 0 0 0 2.5 4v6.3a1.5 1.5 0 0 0 .44 1.06l8.7 8.7a1.5 1.5 0 0 0 2.12 0l6.3-6.3a1.5 1.5 0 0 0 0-2.12l-8.7-8.7a1.5 1.5 0 0 0-1.06-.44Z M6.5 6.5h.01"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
    lock: (
      <>
        <rect x="4" y="9" width="12" height="8" rx="2" />
        <path d="M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9" strokeLinecap="round" />
      </>
    ),
    layout: (
      <>
        <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
        <path d="M2.5 8h15M7.5 8v8.5" strokeLinejoin="round" />
      </>
    ),
    doc: (
      <>
        <path d="M6 2.5h5.5L15.5 6.5V16a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
        <path d="M7 10h6M7 13h6" strokeLinecap="round" />
      </>
    ),
    spark: <path d="M10 2.5l1.6 4.4 4.4 1.6-4.4 1.6L10 14.5l-1.6-4.4L4 8.5l4.4-1.6L10 2.5ZM15.5 13.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z" strokeLinejoin="round" />,
    logout: <path d="M8 17.5H4.5a1 1 0 0 1-1-1v-13a1 1 0 0 1 1-1H8M13 14l4-4-4-4M17 10H7" strokeLinecap="round" strokeLinejoin="round" />,
    external: <path d="M8 12 16 4M9.5 4H16v6.5M15 11v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" strokeLinecap="round" strokeLinejoin="round" />,
    mail: (
      <>
        <rect x="2.5" y="4.5" width="15" height="11" rx="1.5" />
        <path d="m3 5.5 7 5.5 7-5.5" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
    menu: <path d="M3 5.5h14M3 10h14M3 14.5h14" strokeLinecap="round" />,
    close: <path d="M5 5l10 10M15 5 5 15" strokeLinecap="round" />,
    alert: (
      <>
        <circle cx="10" cy="10" r="7.5" />
        <path d="M10 6v4.5M10 13.5h.01" strokeLinecap="round" />
      </>
    ),
    eye: (
      <>
        <path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10Z" strokeLinejoin="round" />
        <circle cx="10" cy="10" r="2.5" />
      </>
    ),
    eyeOff: (
      <>
        <path d="M2 10s3-5.5 8-5.5c1.4 0 2.7.4 3.8 1M18 10s-3 5.5-8 5.5c-1.4 0-2.7-.4-3.8-1M3 3l14 14" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M8.2 8.2a2.5 2.5 0 0 0 3.6 3.6" strokeLinecap="round" />
      </>
    ),
    ticker: (
      <>
        <path d="M3 7.5v5h2.5L11 16V4L5.5 7.5H3Z" strokeLinejoin="round" />
        <path d="M14 7.5a3.5 3.5 0 0 1 0 5M16 5.5a6.5 6.5 0 0 1 0 9" strokeLinecap="round" />
      </>
    ),
    star: <path d="m10 2.8 2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8.1l5-.7Z" strokeLinecap="round" strokeLinejoin="round" />,
    inbox: <path d="m3 11.5 2-7h10l2 7M3 11.5V15a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-3.5M3 11.5h4l1 2h4l1-2h4" strokeLinecap="round" strokeLinejoin="round" />,
    folder: <path d="M2.5 5.5a1 1 0 0 1 1-1h4l1.7 2H16.5a1 1 0 0 1 1 1V15a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1V5.5Z" strokeLinejoin="round" />,
    people: (
      <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.4a6.5 6.5 0 0 1 3.5 5.6" /></>
    ),
    media: (
      <>
        <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
        <circle cx="7" cy="8" r="1.3" />
        <path d="m3 14.5 4.5-4 3.5 3 2.5-2 3.5 3" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
    tv: (
      <>
        <rect x="2.5" y="4" width="15" height="10" rx="1.5" />
        <path d="M7 17h6" strokeLinecap="round" />
      </>
    ),
    chevron: <path d="m6 8 4 4 4-4" strokeLinecap="round" strokeLinejoin="round" />,
    collapse: <path d="m12 5-5 5 5 5M16.5 3.5v13" strokeLinecap="round" strokeLinejoin="round" />,
    scale: (
      <path
        d="M10 2.5v15M4 5.5h12M6.5 5.5 3 12a3.2 3.2 0 0 0 3.5 2 3.2 3.2 0 0 0 3.5-2L6.5 5.5Zm7 0L10 12a3.2 3.2 0 0 0 3.5 2 3.2 3.2 0 0 0 3.5-2l-3.5-6.5Z"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  };
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} className={className}>
      {paths[name]}
    </svg>
  );
}
/** Logo Tòa án (public/logo) đặt cạnh chữ "Quản trị"; chưa có logo thì dùng biểu tượng cán cân */
function BrandMark({ size = "h-11" }: { size?: string }) {
  return (
    <span className={`flex ${size} shrink-0 items-center justify-center border border-ink bg-paper p-1 text-ink`}>
      {site.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={site.logo} alt="Quốc huy Tòa án nhân dân" className="h-full w-auto object-contain" />
      ) : (
        <Icon name="scale" className="h-5 w-5" />
      )}
    </span>
  );
}
function IconSpinner(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" {...p}>
      <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M17.5 10a7.5 7.5 0 0 0-7.5-7.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

// Header HTTP chỉ nhận ký tự Latin-1. Gõ nhầm chữ có dấu (bộ gõ tiếng Việt đang bật)
// sẽ làm fetch ném TypeError TRƯỚC khi gửi gì đi → trước đây bị báo nhầm là "không kết nối được".
const NON_LATIN1 = /[^\u0000-\u00ff]/;

// ---------- Khóa tạm thời khi nhập sai mật khẩu ----------
const LOCK_KEY = "tand_admin_lock";
const SHORT_LOCK_AT = 3; // sai 3 lần → khóa 30 giây
const LONG_LOCK_AT = 5; // sai 5 lần → khóa 5 phút
const SHORT_LOCK_MS = 30_000;
const LONG_LOCK_MS = 5 * 60_000;

// Hình mở khóa dành cho quản trị viên thật: thứ tự nối 9 chấm, đánh số
//   0  1  2
//   3  4  5
//   6  7  8
// ĐỔI hình này trong .env:  NEXT_PUBLIC_UNLOCK_PATTERN=0-3-6-7-4-2-5-8  (rồi khởi động lại `next dev`)
const UNLOCK_PATTERN = process.env.NEXT_PUBLIC_UNLOCK_PATTERN || "0-3-6-7-4-2-5-8";
const MIN_PATTERN_LEN = 4; // phải nối tối thiểu 4 chấm

type LockState = { fails: number; until: number };
const NO_LOCK: LockState = { fails: 0, until: 0 };

function readLock(): LockState {
  try {
    const v = JSON.parse(localStorage.getItem(LOCK_KEY) || "");
    if (typeof v?.fails === "number" && typeof v?.until === "number") return v;
  } catch {}
  return NO_LOCK;
}
function writeLock(s: LockState) {
  try {
    if (s.fails === 0 && s.until === 0) localStorage.removeItem(LOCK_KEY);
    else localStorage.setItem(LOCK_KEY, JSON.stringify(s));
  } catch {}
}
const fmtTime = (sec: number) => `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;

// ---------- Bảng 9 chấm để nối ----------
const DOTS = [
  { x: 40, y: 40 }, { x: 120, y: 40 }, { x: 200, y: 40 },
  { x: 40, y: 120 }, { x: 120, y: 120 }, { x: 200, y: 120 },
  { x: 40, y: 200 }, { x: 120, y: 200 }, { x: 200, y: 200 },
];
const PAD_W = 240;
const PAD_H = 240;
const HIT_RADIUS = 30;

function PatternPad({ onComplete, result }: { onComplete: (path: number[]) => void; result: "ok" | "bad" | null }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const pathRef = useRef<number[]>([]);
  const drawing = useRef(false);
  const [path, setPath] = useState<number[]>([]);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);

  // Sau khi có kết quả thì xóa nét vẽ để vẽ lại.
  useEffect(() => {
    if (!result) return;
    const t = setTimeout(() => {
      pathRef.current = [];
      setPath([]);
    }, 900);
    return () => clearTimeout(t);
  }, [result]);

  const toLocal = (e: React.PointerEvent) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * PAD_W) / r.width, y: ((e.clientY - r.top) * PAD_H) / r.height };
  };
  const addDotAt = (p: { x: number; y: number }) => {
    const i = DOTS.findIndex((d) => Math.hypot(d.x - p.x, d.y - p.y) <= HIT_RADIUS);
    if (i >= 0 && !pathRef.current.includes(i)) {
      const next = [...pathRef.current];
      const last = next[next.length - 1];
      if (last !== undefined) {
        // Nối vượt qua chấm ở giữa (vd 0 → 2 đi ngang qua 1) thì tự chọn luôn chấm đó, giống khóa hình của Android.
        const a = DOTS[last];
        const b = DOTS[i];
        const between = DOTS.map((d, k) => ({ d, k }))
          .filter(({ d, k }) => {
            if (k === last || k === i || next.includes(k)) return false;
            const cross = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x);
            const inBox = d.x >= Math.min(a.x, b.x) && d.x <= Math.max(a.x, b.x) && d.y >= Math.min(a.y, b.y) && d.y <= Math.max(a.y, b.y);
            return cross === 0 && inBox;
          })
          .sort((m, n) => Math.hypot(m.d.x - a.x, m.d.y - a.y) - Math.hypot(n.d.x - a.x, n.d.y - a.y));
        next.push(...between.map((m) => m.k));
      }
      next.push(i);
      pathRef.current = next;
      setPath(next);
    }
  };

  function down(e: React.PointerEvent<SVGSVGElement>) {
    if (result) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    pathRef.current = [];
    setPath([]);
    const p = toLocal(e);
    setCursor(p);
    addDotAt(p);
  }
  function move(e: React.PointerEvent<SVGSVGElement>) {
    if (!drawing.current) return;
    const p = toLocal(e);
    setCursor(p);
    addDotAt(p);
  }
  function up() {
    if (!drawing.current) return;
    drawing.current = false;
    setCursor(null);
    if (pathRef.current.length >= MIN_PATTERN_LEN) onComplete(pathRef.current);
    else {
      pathRef.current = [];
      setPath([]);
    }
  }

  const points = [...path.map((i) => DOTS[i]), ...(cursor && path.length ? [cursor] : [])].map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <svg
      ref={svgRef}
      viewBox={`0 0 ${PAD_W} ${PAD_H}`}
      role="img"
      aria-label="Bảng 9 chấm để nối hình mở khóa"
      className={`w-full touch-none select-none ${result === "bad" ? "text-accent" : "text-ink"}`}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {path.length > 0 && <polyline points={points} fill="none" stroke="currentColor" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />}
      {DOTS.map((d, i) => {
        const on = path.includes(i);
        return (
          <g key={i}>
            {on && <circle cx={d.x} cy={d.y} r={20} fill="none" stroke="currentColor" strokeWidth={1.5} />}
            <circle cx={d.x} cy={d.y} r={on ? 9 : 8} fill="currentColor" opacity={on ? 1 : 0.35} />
          </g>
        );
      })}
    </svg>
  );
}

// ======================================================================================
//  Ô NHẬP MÃ OTP — 6 ô riêng, nhưng bên dưới vẫn là MỘT <input> thật (trong suốt, phủ lên 6 ô).
//  Nhờ vậy giữ nguyên: dán cả mã, tự điền từ tin nhắn/email (one-time-code), xóa lùi, otpRef.focus()/select().
// ======================================================================================
const OTP_LEN = 6;
const OTP_TTL_MS = 5 * 60_000; // khớp OTP_TTL_MS ở lib/adminOtp.ts

const OTP_CSS = `
@keyframes otp-in{from{opacity:0;transform:translateY(14px) scale(.92)}to{opacity:1;transform:none}}
@keyframes otp-pop{0%{transform:scale(.3);opacity:0}55%{transform:scale(1.35)}100%{transform:scale(1);opacity:1}}
@keyframes otp-shake{0%,100%{transform:translateX(0)}15%{transform:translateX(-11px)}30%{transform:translateX(9px)}45%{transform:translateX(-7px)}60%{transform:translateX(5px)}75%{transform:translateX(-3px)}}
@keyframes otp-caret{0%,45%{opacity:1}55%,100%{opacity:0}}
@keyframes otp-wave{0%,100%{transform:translateY(0)}40%{transform:translateY(-16px)}}
@keyframes otp-stripe{to{background-position:17px 0}}
.otp-in{animation:otp-in .5s cubic-bezier(.2,.8,.2,1) both}
.otp-pop{display:inline-block;animation:otp-pop .28s cubic-bezier(.2,.9,.3,1.4) both}
.otp-shake{animation:otp-shake .48s cubic-bezier(.36,.07,.19,.97) both}
.otp-caret{animation:otp-caret 1s steps(1,end) infinite}
.otp-wave{animation:otp-wave .55s cubic-bezier(.3,.7,.3,1) both}
.otp-stripe{background-image:repeating-linear-gradient(135deg,rgba(255,255,255,.28) 0 6px,transparent 6px 12px);background-size:17px 17px;animation:otp-stripe 1s linear infinite}
@media (prefers-reduced-motion:reduce){.otp-in,.otp-pop,.otp-shake,.otp-caret,.otp-wave,.otp-stripe{animation:none!important}}
`;

const OtpBoxes = memo(function OtpBoxes({
  value,
  onChange,
  inputRef,
  error,
  busy,
  success,
  shakeKey,
  describedBy,
}: {
  value: string;
  onChange: (v: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  error: boolean;
  busy: boolean;
  success: boolean;
  shakeKey: number;
  describedBy?: string;
}) {
  const [focused, setFocused] = useState(false);
  const [shaking, setShaking] = useState(false);
  const active = Math.min(value.length, OTP_LEN - 1);

  // Mỗi lần nhập sai (shakeKey tăng) thì rung 6 ô một nhịp.
  useEffect(() => {
    if (shakeKey === 0) return;
    setShaking(true);
    const t = setTimeout(() => setShaking(false), 500);
    return () => clearTimeout(t);
  }, [shakeKey]);

  return (
    <div className="relative mt-3">
      <style>{OTP_CSS}</style>

      <div className={`grid grid-cols-6 gap-2 sm:gap-3 ${shaking ? "otp-shake" : ""}`} aria-hidden>
        {Array.from({ length: OTP_LEN }, (_, i) => {
          const ch = value[i] ?? "";
          const filled = ch !== "";
          const isActive = focused && !busy && !success && i === active && !filled;

          let tone: string;
          if (success) tone = "border-ink bg-ink text-paper";
          else if (error && !filled) tone = "border-accent bg-[#F5F5F5] text-accent";
          else if (filled) tone = "border-ink bg-ink text-paper";
          else if (isActive) tone = "-translate-y-1 border-ink bg-[#F0F0F0] shadow-[4px_4px_0_0_#111111]";
          else tone = "border-neutral-400 bg-transparent text-neutral-300";

          return (
            <div key={i} className="otp-in" style={{ animationDelay: `${i * 55}ms` }}>
              <div
                className={`relative flex aspect-[4/5] items-center justify-center border-2 font-mono text-2xl font-bold tabular-nums transition-all duration-200 sm:text-4xl ${tone} ${success ? "otp-wave" : ""}`}
                style={success ? { animationDelay: `${i * 70}ms` } : undefined}
              >
                {filled ? (
                  <span key={`${i}-${ch}`} className="otp-pop">
                    {ch}
                  </span>
                ) : isActive ? (
                  <span className="otp-caret h-1/2 w-0.5 bg-ink" />
                ) : (
                  <span className="text-lg opacity-60">·</span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Ô nhập thật: phủ kín 6 ô, trong suốt. Không đặt maxLength để dán "123 456" vẫn lấy đủ 6 số. */}
      <input
        id="admin-otp"
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="one-time-code"
        ref={inputRef}
        value={value}
        readOnly={busy || success}
        aria-label="Mã xác thực gồm 6 số"
        aria-invalid={error || undefined}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, OTP_LEN))}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSelect={(e) => {
          // Luôn để con trỏ ở cuối để ô "đang gõ" luôn đúng ô tiếp theo.
          const el = e.currentTarget;
          const n = el.value.length;
          if (el.selectionStart !== n || el.selectionEnd !== n) el.setSelectionRange(n, n);
        }}
        className="absolute inset-0 z-10 h-full w-full cursor-text bg-transparent text-base opacity-0 caret-transparent"
      />
    </div>
  );
});

const LoginForm = memo(function LoginForm({ onSuccess }: { onSuccess: () => void }) {
  // State của ô nhập nằm RIÊNG ở đây: gõ phím chỉ vẽ lại form, không vẽ lại cả AdminShell.
  const [input, setInput] = useState("");
  const [err, setErr] = useState("");
  const [checking, setChecking] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [capsOn, setCapsOn] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // ---------- Bước 2: mã OTP gửi qua email, chỉ xuất hiện sau khi mật khẩu đúng ----------
  const [step, setStep] = useState<"password" | "otp">("password");
  const [loginId, setLoginId] = useState("");
  const [emailMasked, setEmailMasked] = useState("");
  const [otp, setOtp] = useState("");
  const [resendAt, setResendAt] = useState(0); // mốc thời gian được phép "Gửi lại mã" tiếp theo
  const otpRef = useRef<HTMLInputElement>(null);
  const otpFormRef = useRef<HTMLFormElement>(null);
  const [expireAt, setExpireAt] = useState(0); // mốc mã OTP hết hạn (để vẽ thanh đếm ngược)
  const [verified, setVerified] = useState(false); // đã xác thực đúng: chạy hiệu ứng thành công rồi mới vào trang quản trị
  const [shakeKey, setShakeKey] = useState(0); // tăng 1 mỗi lần nhập sai để rung ô
  const autoSentRef = useRef(""); // mã đã tự gửi đi, tránh gửi lặp

  // Trạng thái khóa được lưu trong localStorage nên tải lại trang vẫn còn khóa.
  const [lock, setLock] = useState<LockState>(() => (typeof window === "undefined" ? NO_LOCK : readLock()));
  const [now, setNow] = useState(() => Date.now());
  const [showPad, setShowPad] = useState(false);
  const [padResult, setPadResult] = useState<"ok" | "bad" | null>(null);

  const remaining = Math.max(0, Math.ceil((lock.until - now) / 1000));
  const locked = remaining > 0;
  const longLock = lock.fails >= LONG_LOCK_AT;
  const resendWait = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const ttlLeft = Math.max(0, Math.ceil((expireAt - now) / 1000));
  const otpExpired = step === "otp" && expireAt > 0 && ttlLeft === 0;

  // Đếm ngược mỗi nửa giây — dùng chung cho khóa đăng nhập VÀ đếm giờ "gửi lại mã".
  useEffect(() => {
    if (lock.until <= Date.now() && resendAt <= Date.now() && expireAt <= Date.now()) return;
    const t = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= lock.until && n >= resendAt && n >= expireAt) clearInterval(t);
    }, 500);
    return () => clearInterval(t);
  }, [lock.until, resendAt, expireAt]);

  // Gõ đủ 6 số thì tự gửi đi sau một nhịp ngắn (để kịp thấy số cuối bật lên). Nút "Xác nhận" vẫn dùng được như cũ.
  useEffect(() => {
    if (otp.length < OTP_LEN) autoSentRef.current = "";
    if (step !== "otp" || otp.length !== OTP_LEN || checking || verified) return;
    if (autoSentRef.current === otp) return;
    autoSentRef.current = otp;
    const t = setTimeout(() => otpFormRef.current?.requestSubmit(), 280);
    return () => clearTimeout(t);
  }, [otp, step, checking, verified]);

  // preventScroll: autoFocus của trình duyệt sẽ cuộn (mượt) tới ô nhập → cảm giác "dựt" lúc mở trang.
  // Chạy lại khi hết khóa, hoặc khi chuyển sang bước nhập OTP, để con trỏ về đúng ô đang cần gõ.
  useEffect(() => {
    if (locked) return;
    if (step === "otp") otpRef.current?.focus({ preventScroll: true });
    else inputRef.current?.focus({ preventScroll: true });
  }, [locked, step]);

  function fail(message: string) {
    setErr(message);
    setChecking(false);
    // Đưa con trỏ về đúng ô đang gõ (mật khẩu hoặc OTP) và bôi đen sẵn để gõ lại ngay.
    requestAnimationFrame(() => {
      const el = step === "otp" ? otpRef.current : inputRef.current;
      el?.focus({ preventScroll: true });
      el?.select();
    });
  }

  function registerWrongPassword() {
    const fails = readLock().fails + 1;
    const t = Date.now();
    let until = 0;
    if (fails >= LONG_LOCK_AT) until = t + LONG_LOCK_MS;
    else if (fails === SHORT_LOCK_AT) until = t + SHORT_LOCK_MS;
    const next = { fails, until };
    writeLock(next);
    setLock(next);
    setNow(t);

    if (until) {
      // Vào trạng thái khóa: banner đếm ngược thay cho thông báo lỗi.
      setErr("");
      setInput("");
      setShowPad(false);
      setChecking(false);
      return;
    }
    const left = fails < SHORT_LOCK_AT ? SHORT_LOCK_AT - fails : LONG_LOCK_AT - fails;
    const what = fails < SHORT_LOCK_AT ? "30 giây" : "5 phút";
    fail(`Sai mật khẩu quản trị. Còn ${left} lần thử trước khi bị khóa ${what}.`);
  }

  /** Gọi sau khi mật khẩu đã được xác nhận đúng (r.ok từ /api/admin/ping): xin gửi mã OTP. */
  async function requestOtp() {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000); // gửi email có thể chậm hơn kiểm tra mật khẩu
    try {
      const r = await fetch("/api/admin/otp/request", {
        method: "POST",
        headers: { "x-admin-key": input },
        cache: "no-store",
        signal: ctrl.signal,
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.skipOtp) {
        onSuccess(); // máy chủ đã tắt OTP và cấp phiên luôn
        return;
      }
      if (r.ok && data.loginId) {
        setLoginId(data.loginId);
        setEmailMasked(data.emailMasked || "");
        setOtp("");
        setErr("");
        setChecking(false);
        setStep("otp");
        setResendAt(Date.now() + 45_000); // tối thiểu 45 giây giữa 2 lần "Gửi lại mã"
        setExpireAt(Date.now() + OTP_TTL_MS); // mã mới có hiệu lực 5 phút kể từ lúc gửi
        setNow(Date.now());
        setVerified(false);
        return;
      }
      if (r.status === 429) {
        const wait = r.headers.get("Retry-After");
        return fail(`Thử quá nhiều lần. Vui lòng đợi${wait ? ` ${wait} giây` : " một lúc"} rồi thử lại.`);
      }
      // Mật khẩu đã đúng (nếu không route này đã trả 401 và bị registerWrongPassword xử lý ở submit()),
      // nhưng không gửi được OTP (chưa cấu hình email cho tài khoản, hoặc SMTP lỗi) — không tính là sai mật khẩu.
      fail(data.error || "Không gửi được mã xác thực. Vui lòng thử lại.");
    } catch (error) {
      console.error("[admin login] otp request failed:", error);
      if ((error as Error).name === "AbortError") return fail("Máy chủ phản hồi quá lâu khi gửi email. Vui lòng thử lại.");
      fail("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
    } finally {
      clearTimeout(timer);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (checking || !input || locked) return;

    if (NON_LATIN1.test(input)) {
      fail("Mật khẩu có ký tự có dấu hoặc ký tự đặc biệt. Hãy tắt bộ gõ tiếng Việt rồi nhập lại.");
      return;
    }

    setErr("");
    setChecking(true);

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10000);
    try {
      const r = await fetch("/api/admin/ping", {
        headers: { "x-admin-key": input },
        cache: "no-store",
        signal: ctrl.signal,
      });
      if (r.ok) {
        writeLock(NO_LOCK);
        await requestOtp(); // mật khẩu đúng: KHÔNG vào thẳng, phải qua mã gửi email trước
        return;
      }
      if (r.status === 401 || r.status === 403) return registerWrongPassword();
      if (r.status === 429) {
        const wait = r.headers.get("Retry-After");
        return fail(`Thử quá nhiều lần. Vui lòng đợi${wait ? ` ${wait} giây` : " một lúc"} rồi thử lại.`);
      }
      fail(`Máy chủ gặp lỗi (${r.status}). Vui lòng thử lại sau.`);
    } catch (error) {
      console.error("[admin login] ping failed:", error);
      if ((error as Error).name === "AbortError") return fail("Máy chủ phản hồi quá lâu. Vui lòng thử lại.");
      fail("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
    } finally {
      clearTimeout(timer);
    }
  }

  async function submitOtp(e: React.FormEvent) {
    e.preventDefault();
    if (checking || otp.length !== 6) return;
    setErr("");
    setChecking(true);
    try {
      const r = await fetch("/api/admin/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ loginId, code: otp }),
      });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.ok) {
        writeLock(NO_LOCK);
        setVerified(true); // 6 ô nhảy sóng ~0,6 giây rồi mới vào trang quản trị
        setTimeout(() => onSuccess(), 650);
        return;
      }
      setOtp("");
      setShakeKey((k) => k + 1); // sai mã: rung 6 ô
      fail(data.error || "Mã OTP không đúng.");
    } catch (error) {
      console.error("[admin login] otp verify failed:", error);
      fail("Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
    }
  }

  function backToPassword() {
    setStep("password");
    setOtp("");
    setErr("");
    setLoginId("");
    setExpireAt(0);
    setVerified(false);
    setChecking(false);
  }

  function onPattern(p: number[]) {
    if (p.join("-") === UNLOCK_PATTERN) {
      setPadResult("ok");
      setTimeout(() => {
        writeLock(NO_LOCK);
        setLock(NO_LOCK);
        setShowPad(false);
        setPadResult(null);
        setErr("");
        setInput("");
      }, 600);
    } else {
      setPadResult("bad");
      setTimeout(() => setPadResult(null), 900);
    }
  }

  const [courtMain, ...courtRest] = site.courtName.split(/\s+-\s+/);
  const courtPlace = courtRest.join(" - ");
  const emblem = site.logo ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={site.logo} alt="Quốc huy Tòa án nhân dân" className="h-full w-auto object-contain" />
  ) : (
    <Icon name="scale" className="h-full w-full p-2 text-ink" />
  );

  const hasError = (step === "password" && locked) || !!err;

  return (
    <div className="flex min-h-[80vh] items-center justify-center px-4 py-10">
      <div className="w-full max-w-4xl border border-ink bg-paper shadow-[8px_8px_0_0_#111111]">
        {/* Dải đầu khung đăng nhập */}
        <div className="border-b-4 border-ink px-4 py-2 font-mono text-[11px] uppercase tracking-widest sm:px-6 sm:text-xs">
          Khu vực quản trị
        </div>

        <div className="grid md:grid-cols-12">
          {/* ---------- Bên trái: quốc huy + tên tòa án (nền đen, chỉ từ md) ---------- */}
          <div className="newsprint-texture relative hidden flex-col items-center justify-center gap-8 border-r border-ink bg-ink p-10 text-center text-paper md:col-span-5 md:flex">
            <div className="halftone pointer-events-none absolute inset-0 opacity-10 invert" aria-hidden />
            <div className="relative flex flex-col items-center gap-6">
              <span className="block h-44 border border-neutral-600 p-5">{emblem}</span>
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-neutral-400">{site.portalName}</p>
                <h2 className="mt-3 font-serif text-3xl font-black leading-[0.95] tracking-tighter">{courtMain}</h2>
                {courtPlace && <p className="mt-3 border-t border-neutral-600 pt-3 font-serif text-lg italic">{courtPlace}</p>}
              </div>
            </div>
          </div>

          {/* ---------- Bên phải: biểu mẫu ---------- */}
          <div className="flex flex-col justify-center p-6 sm:p-10 md:col-span-7">
            {/* Điện thoại: thu gọn phần nhận diện lên đầu form */}
            <div className="mb-6 flex items-center gap-3 border-b border-ink pb-5 md:hidden">
              <span className="block h-14 shrink-0 border border-ink bg-paper p-1">{emblem}</span>
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-widest text-[var(--muted)]">{site.portalName}</p>
                <p className="font-serif text-lg font-black leading-tight">{courtMain}</p>
              </div>
            </div>

            <h1 className="font-serif text-4xl font-black leading-[0.95] tracking-tighter text-[var(--ink)] sm:text-5xl">
              {step === "otp" ? "Xác thực email" : "Đăng nhập"}
            </h1>
            <div className="mt-5 border-t-4 border-ink" />
            <div className="mt-[3px] border-t border-ink" />

            {step === "password" ? (
              <form onSubmit={submit} noValidate className="mt-6">
                <label htmlFor="admin-password" className="block font-mono text-xs uppercase tracking-widest text-[var(--ink)]">
                  Mật khẩu quản trị
                </label>
                <div className="relative mt-2">
                  <input
                    id="admin-password"
                    type={showPw ? "text" : "password"}
                    ref={inputRef}
                    value={input}
                    disabled={locked}
                    onChange={(e) => {
                      setInput(e.target.value);
                      if (err) setErr("");
                    }}
                    onKeyUp={(e) => setCapsOn(e.getModifierState("CapsLock"))}
                    onBlur={() => setCapsOn(false)}
                    placeholder="••••••••"
                    autoComplete="off"
                    aria-invalid={hasError ? true : undefined}
                    aria-describedby={hasError ? "admin-error" : undefined}
                    className={`min-h-[52px] w-full border-b-2 bg-transparent py-2 pl-3 pr-14 font-mono text-base transition-colors duration-200 placeholder:text-neutral-400 focus-visible:bg-[#F0F0F0] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 ${
                      hasError ? "border-accent" : "border-ink"
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    aria-pressed={showPw}
                    aria-label={showPw ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    title={showPw ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    className="absolute right-0 top-0 flex h-[52px] w-[52px] items-center justify-center border-l border-ink transition-colors duration-200 hover:bg-ink hover:text-paper"
                  >
                    <Icon name={showPw ? "eyeOff" : "eye"} className="h-5 w-5" />
                  </button>
                </div>

                {/* Thông báo nằm SÁT dưới ô nhập. Chỉ chiếm chỗ khi có nội dung. */}
                <div className="mt-2 min-h-[28px]">
                  {locked ? (
                    <div id="admin-error" role="alert" className="border-l-4 border-accent bg-[#F5F5F5] px-3 py-2 text-sm">
                      <p className="flex items-start gap-2 font-semibold text-accent">
                        <Icon name="lock" className="mt-0.5 h-4 w-4 shrink-0" />
                        <span>{longLock ? "Nhập sai 5 lần. Tạm khóa 5 phút." : "Nhập sai 3 lần. Tạm khóa 30 giây."}</span>
                      </p>
                      <p aria-hidden className="mt-1 pl-6 font-mono text-lg tabular-nums text-[var(--ink)]">
                        {fmtTime(remaining)}
                      </p>
                      {longLock && (
                        <button
                          type="button"
                          onClick={() => setShowPad((v) => !v)}
                          aria-expanded={showPad}
                          className="mt-2 ml-6 font-mono text-xs uppercase tracking-widest decoration-accent decoration-2 underline-offset-4 hover:text-accent hover:underline"
                        >
                          {showPad ? "Đóng bảng mở khóa" : "Mở khóa bằng hình vẽ"}
                        </button>
                      )}
                    </div>
                  ) : err ? (
                    <p id="admin-error" role="alert" className="flex items-start gap-2 border-l-4 border-accent bg-[#F5F5F5] px-3 py-1.5 text-sm font-semibold text-accent">
                      <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{err}</span>
                    </p>
                  ) : capsOn ? (
                    <p role="status" className="inline-block bg-ink px-2 py-1 font-mono text-[11px] uppercase tracking-widest text-paper">
                      Đang bật Caps Lock
                    </p>
                  ) : null}
                </div>

                {/* Bảng 9 chấm: chỉ dùng được khi đang bị khóa 5 phút */}
                {locked && longLock && showPad && (
                  <div className="mt-3 border border-ink p-4">
                    <p className="font-mono text-xs uppercase tracking-widest">Mở khóa cho quản trị viên</p>
                    <div className="mx-auto mt-3 w-full max-w-[240px]">
                      <PatternPad onComplete={onPattern} result={padResult} />
                    </div>
                    <p role="status" className={`mt-2 text-center text-sm ${padResult === "bad" ? "font-semibold text-accent" : "text-[var(--muted)]"}`}>
                      {padResult === "bad"
                        ? "Hình vẽ không đúng. Thử lại."
                        : padResult === "ok"
                          ? "Đã mở khóa."
                          : "Giữ chuột và nối các chấm theo đúng thứ tự, rồi thả ra."}
                    </p>
                  </div>
                )}

                <button
                  disabled={!input || checking || locked}
                  aria-busy={checking}
                  className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 border border-transparent bg-ink font-mono text-sm uppercase tracking-widest text-paper transition-all duration-200 hover:border-ink hover:bg-paper hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-transparent disabled:hover:bg-ink disabled:hover:text-paper"
                >
                  {checking && <IconSpinner className="h-4 w-4 animate-spin" />}
                  {checking ? "Đang kiểm tra…" : locked ? `Thử lại sau ${fmtTime(remaining)}` : "Đăng nhập"}
                </button>
              </form>
            ) : (
              <form ref={otpFormRef} onSubmit={submitOtp} noValidate className="mt-6">
                <div className="border-l-4 border-ink bg-[#F5F5F5] px-3 py-2.5 text-sm">
                  <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--muted)]">Đã gửi mã xác thực</p>
                  <p className="mt-1 text-[var(--ink)]">
                    Mật khẩu đúng. Mã gồm 6 số đã gửi tới email <span className="font-semibold">{emailMasked || "đã đăng ký"}</span>, có hiệu lực trong 5 phút.
                  </p>
                </div>

                <label htmlFor="admin-otp" className="mt-6 block font-mono text-xs uppercase tracking-widest text-[var(--ink)]">
                  Mã xác thực (6 số)
                </label>

                <OtpBoxes
                  value={otp}
                  onChange={(v) => {
                    setOtp(v);
                    if (err) setErr("");
                  }}
                  inputRef={otpRef}
                  error={!!err}
                  busy={checking}
                  success={verified}
                  shakeKey={shakeKey}
                  describedBy={err ? "admin-error" : undefined}
                />

                {/* Thời hạn mã: thanh chạy ngược, đỏ khi còn dưới 1 phút */}
                <div className="mt-5">
                  <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-widest">
                    <span className={otpExpired ? "font-semibold text-accent" : "text-[var(--muted)]"}>
                      {otpExpired ? "Mã đã hết hạn" : "Mã hết hạn sau"}
                    </span>
                    <span aria-hidden className={`tabular-nums ${ttlLeft <= 60 ? "text-accent" : "text-[var(--ink)]"}`}>
                      {fmtTime(ttlLeft)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden border border-ink" role="presentation">
                    <div
                      className={`otp-stripe h-full origin-left transition-transform duration-500 ease-linear ${ttlLeft <= 60 ? "bg-accent" : "bg-ink"}`}
                      style={{ transform: `scaleX(${Math.min(1, ttlLeft / (OTP_TTL_MS / 1000))})` }}
                    />
                  </div>
                </div>

                <div className="mt-3 min-h-[28px]">
                  {err ? (
                    <p id="admin-error" role="alert" className="flex items-start gap-2 border-l-4 border-accent bg-[#F5F5F5] px-3 py-1.5 text-sm font-semibold text-accent">
                      <Icon name="alert" className="mt-0.5 h-4 w-4 shrink-0" />
                      <span>{err}</span>
                    </p>
                  ) : otpExpired ? (
                    <p role="status" className="border-l-4 border-accent bg-[#F5F5F5] px-3 py-1.5 text-sm text-accent">
                      Mã này không còn dùng được. Bấm “Gửi lại mã” để nhận mã mới.
                    </p>
                  ) : null}
                </div>

                <button
                  disabled={otp.length !== OTP_LEN || checking || verified}
                  aria-busy={checking}
                  className="mt-4 flex min-h-[52px] w-full items-center justify-center gap-2 border border-transparent bg-ink font-mono text-sm uppercase tracking-widest text-paper transition-all duration-200 hover:border-ink hover:bg-paper hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-transparent disabled:hover:bg-ink disabled:hover:text-paper"
                >
                  {checking && !verified && <IconSpinner className="h-4 w-4 animate-spin" />}
                  {verified ? "✓ Đã xác thực" : checking ? "Đang xác thực…" : "Xác nhận"}
                </button>

                <div className="mt-4 flex items-center justify-between font-mono text-xs uppercase tracking-widest">
                  <button type="button" disabled={verified} onClick={backToPassword} className="underline-offset-4 hover:text-accent hover:underline disabled:opacity-40">
                    ← Nhập lại mật khẩu
                  </button>
                  <button
                    type="button"
                    disabled={resendWait > 0 || checking}
                    onClick={requestOtp}
                    className={`underline-offset-4 hover:text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-40 disabled:no-underline ${
                      otpExpired && resendWait === 0 ? "font-semibold text-accent underline" : ""
                    }`}
                  >
                    {resendWait > 0 ? `Gửi lại mã (${resendWait}s)` : "Gửi lại mã"}
                  </button>
                </div>
              </form>
            )}

            <Link
              href="/"
              className="mt-6 inline-flex min-h-[44px] items-center gap-1.5 self-start font-mono text-xs uppercase tracking-widest underline-offset-4 decoration-2 decoration-accent transition-colors duration-200 hover:text-accent hover:underline"
            >
              ← Về cổng thông tin điện tử
            </Link>
          </div>
        </div>

        {/* Chân khung */}
        <div className="border-t border-ink px-4 py-2 font-mono text-[11px] uppercase tracking-widest text-[var(--muted)] sm:px-6">
          {site.edition.place}
        </div>
      </div>
    </div>
  );
});

type TipFn = (el: HTMLElement | null, label?: string, hint?: string) => void;

/** Phần thân dùng chung cho sidebar máy tính và ngăn kéo di động: danh sách menu + chân (về cổng, thu gọn, đăng xuất). */
function SidebarBody({
  pathname,
  collapsed,
  mobile,
  onTip,
  onToggleCollapsed,
  onLogout,
}: {
  pathname: string;
  collapsed: boolean;
  mobile: boolean;
  onTip: TipFn;
  onToggleCollapsed: () => void;
  onLogout: () => void;
}) {
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const toggleGroup = (id: string) => setClosed((c) => ({ ...c, [id]: !c[id] }));

  // Khi thu gọn thành thanh biểu tượng thì hiện chú thích nổi bên phải mỗi biểu tượng.
  const tipProps = (label: string, hint?: string) =>
    collapsed && !mobile
      ? {
          onMouseEnter: (e: React.MouseEvent<HTMLElement>) => onTip(e.currentTarget, label, hint),
          onFocus: (e: React.FocusEvent<HTMLElement>) => onTip(e.currentTarget, label, hint),
          onMouseLeave: () => onTip(null),
          onBlur: () => onTip(null),
        }
      : {};

  return (
    <>
      <nav aria-label="Menu quản trị" className="sb-nav">
        {NAV.map((group, gi) => {
          const open = !closed[group.id];
          return (
            <div key={group.id} className="sb-group" style={{ ["--i" as string]: gi }}>
              {group.title && (
                <button type="button" className="sb-group-h font-mono" aria-expanded={open} onClick={() => toggleGroup(group.id)}>
                  <span>{group.title}</span>
                  <i className="sb-rule" />
                  <Icon name="chevron" className="sb-chev" />
                </button>
              )}
              <div className="sb-group-b" data-open={group.title ? open : true}>
                <div>
                  {group.items.map((n) => {
                    const active = isActivePath(pathname, n.href);
                    return (
                      <Link
                        key={n.href}
                        href={n.href}
                        aria-current={active ? "page" : undefined}
                        aria-label={collapsed && !mobile ? n.label : undefined}
                        title={active || mobile || collapsed ? undefined : n.hint}
                        data-active={active}
                        className="sb-item"
                        {...tipProps(n.label, n.hint)}
                      >
                        <span className="sb-ico">
                          <Icon name={n.icon} />
                        </span>
                        <span className="sb-txt">
                          <span className="sb-label">{n.label}</span>
                          <span className="sb-hint">
                            <span>{n.hint}</span>
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </nav>

      <div className="sb-foot">
        <Link href="/" className="sb-item" aria-label={collapsed && !mobile ? "Về cổng thông tin" : undefined} {...tipProps("Về cổng thông tin")}>
          <span className="sb-ico"><Icon name="external" /></span>
          <span className="sb-txt"><span className="sb-label">Về cổng thông tin</span></span>
        </Link>
        {!mobile && (
          <button
            type="button"
            className="sb-item sb-toggle"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? "Mở rộng thanh menu" : "Thu gọn thanh menu"}
            aria-pressed={collapsed}
            {...tipProps(collapsed ? "Mở rộng menu" : "Thu gọn menu")}
          >
            <span className="sb-ico"><Icon name="collapse" /></span>
            <span className="sb-txt"><span className="sb-label">Thu gọn menu</span></span>
          </button>
        )}
        {/* Máy tính đã có nút Đăng xuất ở thanh trên, nên chỉ hiện ở ngăn kéo di động */}
        {mobile && (
          <button type="button" className="sb-item sb-item--danger" onClick={onLogout}>
            <span className="sb-ico"><Icon name="logout" /></span>
            <span className="sb-txt"><span className="sb-label">Đăng xuất</span></span>
          </button>
        )}
      </div>
    </>
  );
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [ready, setReady] = useState(false);
  const [key, setKeyState] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [tip, setTip] = useState<{ label: string; hint?: string; top: number } | null>(null);

  // Tiêu đề tab theo trang đang mở: "Nội dung bản tin · Quản trị" (chọn mục có đường dẫn khớp dài nhất).
  useEffect(() => {
    const cur = FLAT_NAV.filter((n) => pathname === n.href || pathname?.startsWith(n.href + "/")).sort((a, b) => b.href.length - a.href.length)[0];
    const title = cur ? `${cur.label} · Quản trị` : "Quản trị · Lịch xét xử";
    document.title = title;
    const t = setTimeout(() => { document.title = title; }, 60); // phòng khi Next đặt lại tiêu đề mặc định ngay sau khi chuyển trang
    return () => clearTimeout(t);
  }, [pathname]);

  // Mở trang: hỏi máy chủ "tôi còn phiên đăng nhập không?" (cookie HttpOnly tự được gửi kèm). Đúng MỘT lần.
  useEffect(() => {
    try {
      sessionStorage.removeItem(LEGACY_STORAGE_KEY); // bản cũ từng lưu mật khẩu ở đây
    } catch {}
    let cancelled = false;
    fetch("/api/admin/session", { cache: "no-store" })
      .then((r) => {
        if (cancelled) return;
        if (r.ok) {
          setKeyState(SESSION_MARK);
          setUnlocked(true);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Khôi phục trạng thái thu gọn sidebar đã lưu.
  useEffect(() => {
    try {
      if (localStorage.getItem(SB_KEY) === "1") setCollapsed(true);
    } catch {}
  }, []);

  // Đóng menu di động mỗi khi chuyển trang.
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  // Ngăn kéo di động đang mở: khóa cuộn nền, nhấn Esc để đóng.
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [mobileOpen]);

  // Đăng xuất: máy chủ hủy phiên (thu hồi ngay) và xóa cookie. Các trang cũng gọi hàm này khi nhận 401 (phiên hết hạn).
  const clear = () => {
    fetch("/api/admin/session", { method: "DELETE", headers: { "x-admin-key": SESSION_MARK } }).catch(() => {});
    setKeyState("");
    setUnlocked(false);
  };

  // Đăng xuất MỌI thiết bị của tài khoản này (dùng khi nghi lộ mật khẩu hoặc mất máy).
  const clearAll = () => {
    if (!window.confirm("Đăng xuất khỏi TẤT CẢ thiết bị đang đăng nhập bằng tài khoản này?")) return;
    fetch("/api/admin/session?all=1", { method: "DELETE", headers: { "x-admin-key": SESSION_MARK } }).catch(() => {});
    setKeyState("");
    setUnlocked(false);
  };

  // Đăng nhập xong: máy chủ đã cấp cookie phiên ở bước xác thực OTP, chỉ cần mở khóa giao diện.
  const onLogin = useCallback(() => {
    setKeyState(SESSION_MARK);
    setUnlocked(true);
  }, []);

  const showTip = useCallback<TipFn>((el, label, hint) => {
    if (!el || !label) return setTip(null);
    const r = el.getBoundingClientRect();
    setTip({ label, hint, top: r.top + r.height / 2 });
  }, []);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    setTip(null);
    try {
      localStorage.setItem(SB_KEY, next ? "1" : "0");
    } catch {}
  };

  if (!ready) {
    return (
      <div className="flex min-h-[80vh] items-center justify-center">
        <IconSpinner className="h-6 w-6 animate-spin text-[var(--brand)]" />
      </div>
    );
  }

  if (!unlocked) return <LoginForm onSuccess={onLogin} />;

  const current = FLAT_NAV.find((n) => isActivePath(pathname, n.href));

  return (
    <AdminKeyContext.Provider value={{ key, clear }}>
      <AdminDialogProvider>
      <div className="min-h-screen md:flex">
        {/* ---------- Sidebar (màn hình từ md trở lên) ---------- */}
        <aside className="sb hidden shrink-0 self-start md:sticky md:top-0 md:flex md:h-screen md:flex-col" data-collapsed={collapsed} aria-label="Thanh bên quản trị">
          <Link href="/admin" className="sb-brand" aria-label="Quản trị — về Tổng quan">
            <BrandMark size="h-10" />
            <span className="sb-brand-txt">
              <span className="sb-eyebrow block font-mono">TAND Khu vực 1 · TP.HCM</span>
              <span className="sb-title block font-serif">Quản trị</span>
            </span>
          </Link>
          <SidebarBody pathname={pathname} collapsed={collapsed} mobile={false} onTip={showTip} onToggleCollapsed={toggleCollapsed} onLogout={clear} />
        </aside>

        {/* Chú thích nổi khi sidebar thu gọn */}
        {tip && collapsed && (
          <div className="sb-tip" role="tooltip" style={{ top: tip.top }}>
            <b>{tip.label}</b>
            {tip.hint && <span>{tip.hint}</span>}
          </div>
        )}

        {/* ---------- Cột nội dung chính ---------- */}
        <div className="min-w-0 flex-1">
          {/* Topbar */}
          <header className="sticky top-0 z-20 flex h-[68px] items-center gap-3 border-b border-ink bg-paper px-4 sm:px-6">
            <button
              onClick={() => setMobileOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center text-[var(--ink)] transition-colors hover:bg-[var(--page)] md:hidden"
              aria-label="Mở menu"
              aria-expanded={mobileOpen}
            >
              <Icon name="menu" className="h-5 w-5" />
            </button>
            <div className="min-w-0 flex-1">
              <p className="truncate font-mono text-[11px] uppercase tracking-widest text-[var(--muted)]">{current?.group ?? "Quản trị"}</p>
              <div className="flex items-center gap-2">
                <h1 className="truncate font-serif text-xl font-black leading-tight text-[var(--ink)] sm:text-2xl">{current?.label ?? "Quản trị"}</h1>
                {current?.hint && (
                  <span className="sb-help" tabIndex={0} aria-label={current.hint}>?<span role="tooltip">{current.hint}</span></span>
                )}
              </div>
            </div>
            <button
              onClick={clearAll}
              title="Đăng xuất khỏi mọi thiết bị đang đăng nhập bằng tài khoản này"
              className="hidden shrink-0 items-center gap-1.5 px-2 py-2 text-xs font-semibold text-[var(--muted)] transition-colors hover:bg-red-50 hover:text-red-700 md:flex"
            >
              Mọi thiết bị
            </button>
            <button
              onClick={clear}
              className="hidden shrink-0 items-center gap-1.5 px-3 py-2 text-sm font-semibold text-[var(--muted)] transition-colors hover:bg-red-50 hover:text-red-700 md:flex"
            >
              <Icon name="logout" className="h-4 w-4" /> Đăng xuất
            </button>
          </header>

          {/* Menu ngang cho màn hình nhỏ */}
          <nav className="flex gap-1.5 overflow-x-auto border-b border-[var(--line)] bg-paper px-4 py-2.5 md:hidden" aria-label="Menu quản trị (thu gọn)">
            {FLAT_NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={isActivePath(pathname, n.href) ? "page" : undefined}
                className={`shrink-0 px-3 py-1.5 text-sm font-semibold transition-colors ${
                  isActivePath(pathname, n.href) ? "bg-[var(--brand)] text-white" : "bg-[var(--page)] text-[var(--ink)]"
                }`}
              >
                {n.label}
              </Link>
            ))}
          </nav>

          <div className="px-4 py-6 sm:px-6">{children}</div>
        </div>

        {/* ---------- Ngăn kéo menu cho di động (luôn có trong DOM để trượt vào/ra mượt) ---------- */}
        <div className="sb-drawer md:hidden" data-open={mobileOpen}>
          <div className="sb-scrim" onClick={() => setMobileOpen(false)} />
          <div className="sb-panel sb--mobile" role="dialog" aria-modal="true" aria-label="Menu quản trị">
            <div className="sb-brand">
              <BrandMark size="h-10" />
              <span className="sb-brand-txt">
                <span className="sb-eyebrow block font-mono">TAND Khu vực 1 · TP.HCM</span>
                <span className="sb-title block font-serif">Quản trị</span>
              </span>
              <button type="button" className="sb-close" onClick={() => setMobileOpen(false)} aria-label="Đóng menu">
                <Icon name="close" className="h-5 w-5" />
              </button>
            </div>
            <SidebarBody pathname={pathname} collapsed={false} mobile onTip={showTip} onToggleCollapsed={toggleCollapsed} onLogout={clear} />
          </div>
        </div>
      </div>
        {/* Trợ lý AI: mascot nổi ở góc phải dưới, bấm vào để giao việc */}
        <AiAssistant adminKey={key} onAuthExpired={clear} />
      </AdminDialogProvider>
    </AdminKeyContext.Provider>
  );
}