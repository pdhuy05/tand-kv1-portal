"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { site } from "@/config/site";
import { resolveColor } from "@/lib/palette";
import DatePicker from "@/components/DatePicker";
import ScrollEffects from "@/components/ScrollEffects";
import { useFacets } from "@/lib/useFacets";
import "./home.css";

/* ============================================================
 *  Trang chủ: Tra cứu lịch xét xử (phong cách Newsprint: góc vuông, viền mực, bóng cứng lệch).
 *  Bố cục HAI CỘT cho màn hình ≥1024px: bộ lọc nằm bên TRÁI và dính khi cuộn, kết quả bên PHẢI.
 *  Người dân tìm, chọn ngày, đổi bộ lọc và đọc kết quả trên cùng một màn hình, không phải cuộn lên xuống.
 *   Cột trái : ô tìm kiếm · bộ lọc đang áp dụng · lịch 2 tuần kèm số phiên mỗi ngày · loại án · phòng xử, người xử · công tắc.
 *   Cột phải : số phiên + sắp xếp · danh sách gom theo ngày (tiêu đề ngày dính khi cuộn) · phân trang.
 *  Điện thoại/máy tính bảng: xếp chồng; bộ lọc thu gọn (chỉ còn ô tìm kiếm + nút “Chọn ngày và bộ lọc”).
 *  Bộ lọc nằm trên địa chỉ trang nên có thể sao chép liên kết gửi người khác. Phím "/" nhảy vào ô tìm kiếm, Esc xóa từ khóa.
 * ============================================================ */

type Hearing = {
  _id: string;
  dateKey: string;
  time: string;
  campus: string;
  roomName: string;
  title: string;
  caseNumber: string;
  caseType: string | null;
  caseTypeCode: string | null;
  disputeDetail: string;
  judge: string;
  note: string;
  status: "scheduled" | "postponed";
  isOnline: boolean;
  isRestricted: boolean;
};

const STRIP_DAYS = 14;
const PAGE_SIZE = 30;
// Lưới cột (màn hình rộng): giờ · vụ việc · nơi xử.
const COLS = "md:grid-cols-[96px_minmax(0,1fr)_240px] lg:grid-cols-[96px_minmax(0,1fr)] xl:grid-cols-[110px_minmax(0,1fr)_300px]";
const WEEKDAY_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const WEEKDAY_LONG = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"];

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (dt: Date) => `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
const parseYmd = (key: string) => { const [y, m, day] = key.split("-").map(Number); return new Date(y, m - 1, day); };
const addDays = (dt: Date, n: number) => new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n);
/** Thứ Hai của tuần chứa ngày dt: lịch luôn bắt đầu từ thứ Hai nên các ô ngày thẳng hàng theo thứ. */
const mondayOf = (dt: Date) => addDays(dt, -((dt.getDay() + 6) % 7));
const vnDate = (key: string) => key.split("-").reverse().join("/");

/** Tách "Nguyên đơn - Bị đơn" từ cột Tên hồ sơ. Vụ hình sự chỉ có bị cáo. */
function parties(h: Hearing): [string, string] {
  if (h.isRestricted) return ["", ""];
  if (h.caseTypeCode === "HS") return ["", h.title];
  const [first, ...rest] = h.title.split(/\s+[-–—]\s+/);
  return [first, rest.join(" - ")];
}

/** Chọn chữ trắng hoặc đen cho dễ đọc trên nền màu admin đã đặt (giữ nguyên màu nền, không pha nhạt). */
function textOn(bg: string): string {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(bg.trim());
  if (!m) return "#fff";
  const hex = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.179 ? "#111" : "#fff"; // 0.179 là ngưỡng tương phản tốt nhất giữa chữ đen và chữ trắng
}

/** Danh sách số trang gọn: 1 … 4 5 6 … 20 */
function pageList(page: number, pages: number): (number | "…")[] {
  const set = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | "…")[] = [];
  sorted.forEach((n, i) => { if (i && n - sorted[i - 1] > 1) out.push("…"); out.push(n); });
  return out;
}

/* ---------- Biểu tượng ---------- */
const P = {
  search: "M9 15.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM14 14l3.5 3.5",
  x: "M5 5l10 10M15 5 5 15",
  left: "M12 5l-5 5 5 5",
  right: "M8 5l5 5-5 5",
  sort: "M6 4v12M6 16l-2.5-2.5M6 16l2.5-2.5M14 16V4M14 4l-2.5 2.5M14 4l2.5 2.5",
};
const Ico = ({ d: path, className = "h-4 w-4" }: { d: string; className?: string }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} className={className} aria-hidden>
    <path d={path} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** Độ trễ so le cho hiệu ứng hiện dần (ms). */
const stagger = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/** Ô nhập / ô chọn: cao 44px trên điện thoại, 40px từ màn hình vừa trở lên. */
const field = "h-11 w-full border border-rule bg-white px-3 text-[15px] transition-colors duration-150 placeholder:text-neutral-500 hover:border-ink focus-visible:border-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/10 md:h-10";
/** Nút nhỏ (loại án, công tắc lọc) cao 30px, vùng bấm mở rộng bằng .hr-hit. Bật: nền đen; tắt: viền xám. */
const pill = "hr-hit inline-flex h-[30px] shrink-0 items-center gap-2 border px-3 text-[15px] font-medium transition-colors duration-150";
const pillOff = "border-rule bg-white hover:border-ink";
const pillOn = "border-ink bg-ink text-paper";
const squareBtn = "flex h-11 w-11 shrink-0 items-center justify-center border border-rule bg-white transition-colors hover:border-ink md:h-10 md:w-10";

/** Nhãn nhỏ đầu mỗi nhóm bộ lọc. */
const label = "font-mono text-xs font-bold uppercase tracking-wider text-[var(--muted)]";
/** Nút mũi tên nhỏ của lịch. */
const calBtn = "flex h-9 w-9 shrink-0 items-center justify-center border border-rule bg-white transition-colors hover:border-ink";

/* ============================================================
 *  Số liệu ở đầu trang
 * ============================================================ */
function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex flex-col-reverse border-l-2 border-accent pl-3">
      <dt className="mt-1.5 text-[13px] leading-none text-[var(--muted)]">{label}</dt>
      <dd className="font-serif text-2xl font-black leading-none tabular-nums sm:text-[28px]">{value}</dd>
    </div>
  );
}

/* ============================================================
 *  Một dòng phiên tòa: chữ to, ghi đủ chữ (không viết tắt) để đọc là hiểu.
 *  GIỜ (rất to) · LOẠI ÁN + TÊN VỤ VIỆC + Nguyên đơn / Bị đơn · PHÒNG XỬ + Người xử.
 * ============================================================ */
function HearingRow({ h, index, color }: { h: Hearing; index: number; color: string }) {
  const [plaintiff, defendant] = parties(h);
  const postponed = h.status === "postponed";
  const headline = h.disputeDetail || (h.isRestricted ? "Phiên xét xử không công khai" : h.title);
  const defendantLabel = h.caseTypeCode === "HS" ? "Bị cáo" : "Bị đơn";
  return (
    <li
      className={`hr-row grid grid-cols-[5.25rem_minmax(0,1fr)] gap-x-4 gap-y-3 border-b border-rule/70 px-4 py-5 last:border-b-0 sm:px-6 md:gap-x-6 md:py-6 ${COLS}`}
      style={stagger(Math.min(index, 10) * 45)}
    >
      {/* Giờ */}
      <div>
        <p className={`text-[28px] font-extrabold leading-none tabular-nums sm:text-[32px] ${postponed ? "text-[var(--muted)] line-through decoration-accent decoration-[3px]" : ""}`}>{h.time}</p>
        {postponed && <span className="mt-2.5 inline-block bg-accent px-2 py-0.5 text-[13px] font-bold uppercase tracking-wide text-white">Hoãn</span>}
      </div>

      {/* Vụ việc */}
      <div className="min-w-0">
        <p className="mb-2">
          <span
            className="inline-flex max-w-full items-center px-2.5 py-0.5 text-[15px] font-bold leading-snug"
            style={{ backgroundColor: color, color: textOn(color) }}
            title={h.caseTypeCode ?? undefined}
          >
            <span className="min-w-0">{h.caseType || h.caseTypeCode || "Chưa rõ loại án"}</span>
          </span>
        </p>
        <p className="text-lg font-bold leading-snug sm:text-xl">
          {headline}
          {h.isOnline && <span className="ml-2.5 border border-ink px-2 py-0.5 align-middle text-[13px] font-bold uppercase tracking-wide">Trực tuyến</span>}
        </p>
        {h.isRestricted ? (
          <p className="mt-2 text-[15px] text-[var(--muted)]">Thông tin đương sự không công khai.</p>
        ) : (plaintiff || defendant) && (
          <div className="mt-2.5 space-y-2 text-[15px] leading-snug sm:space-y-1.5">
            {plaintiff && (
              <p className="flex flex-col gap-0.5 sm:grid sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-2">
                <span className="text-[var(--muted)]">Nguyên đơn</span><span className="min-w-0 font-semibold">{plaintiff}</span>
              </p>
            )}
            {defendant && (
              <p className="flex flex-col gap-0.5 sm:grid sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-2">
                <span className="text-[var(--muted)]">{defendantLabel}</span><span className="min-w-0 font-semibold">{defendant}</span>
              </p>
            )}
          </div>
        )}
        <p className="mt-2.5 font-mono text-sm text-[var(--muted)]/80">{h.caseNumber}</p>
        {h.note && <p className="mt-1 text-[15px] text-[var(--muted)]">{h.note}</p>}
      </div>

      {/* Nơi xử */}
      <div className="col-start-2 min-w-0 md:col-start-auto md:border-l md:border-rule/70 md:pl-6 lg:col-start-2 lg:border-l-0 lg:pl-0 xl:col-start-auto xl:border-l xl:pl-6">
        <p className="text-lg font-bold leading-snug md:text-[19px]">{h.roomName}</p>
        {h.campus && <p className="text-[15px] text-[var(--muted)]">{h.campus}</p>}
        <p className="mt-2 text-[15px] leading-snug"><span className="text-[var(--muted)]">Người xử: </span><span className="font-semibold">{h.judge || "—"}</span></p>
      </div>
    </li>
  );
}

function SkeletonRow({ i }: { i: number }) {
  return (
    <li className={`grid grid-cols-[5.25rem_minmax(0,1fr)] gap-x-4 gap-y-3 border-b border-rule/70 px-4 py-5 sm:px-6 md:gap-x-6 md:py-6 ${COLS}`} aria-hidden>
      <div className="space-y-2"><div className="h-8 w-16 animate-pulse bg-neutral-200" /></div>
      <div className="space-y-2.5">
        <div className="h-6 w-40 animate-pulse bg-neutral-200" />
        <div className="h-5 animate-pulse bg-neutral-200" style={{ width: `${65 + (i % 3) * 10}%` }} />
        <div className="h-4 w-2/3 animate-pulse bg-neutral-200" />
        <div className="h-4 w-1/2 animate-pulse bg-neutral-200" />
      </div>
      <div className="col-start-2 space-y-2 md:col-start-auto md:pl-6 lg:col-start-2 lg:pl-0 xl:col-start-auto xl:pl-6"><div className="h-5 w-3/4 animate-pulse bg-neutral-200" /><div className="h-4 w-1/2 animate-pulse bg-neutral-200" /></div>
    </li>
  );
}

/* ============================================================ */

export default function SearchPage() {
  const today = useMemo(() => new Date(), []);
  const todayKey = ymd(today);
  const tomorrowKey = ymd(addDays(today, 1));
  const yesterdayKey = ymd(addDays(today, -1));

  // Bộ lọc
  const [q, setQ] = useState("");
  const [type, setType] = useState("");
  const [room, setRoom] = useState("");
  const [judge, setJudge] = useState("");
  const [postponed, setPostponed] = useState(false);
  const [online, setOnline] = useState(false);
  const [date, setDate] = useState(""); // để trống = từ hôm nay trở đi
  const [sort, setSort] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(1);
  const [stripStart, setStripStart] = useState<Date>(() => mondayOf(new Date())); // đầu lịch 2 tuần (luôn là thứ Hai)
  const [filtersOpen, setFiltersOpen] = useState(false); // chỉ dùng trên điện thoại: mở/đóng khối lọc
  const [ready, setReady] = useState(false); // đã đọc xong bộ lọc từ địa chỉ trang

  const facets = useFacets(); // dùng chung một lần gọi /api/hearings/facets với dải “Bản tin”
  const [items, setItems] = useState<Hearing[]>([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState("");
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [countsReady, setCountsReady] = useState(false);
  const [todayCount, setTodayCount] = useState<number | null>(null);
  const [upcoming, setUpcoming] = useState<number | null>(null);
  const [navH, setNavH] = useState(48);
  const searchRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLElement>(null);

  /* --- 1. Đọc bộ lọc từ địa chỉ trang (liên kết được chia sẻ) --- */
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    setQ(sp.get("q") || "");
    setType((sp.get("type") || "").toUpperCase());
    setRoom(sp.get("room") || "");
    setJudge(sp.get("judge") || "");
    setPostponed(sp.get("status") === "postponed");
    setOnline(sp.get("online") === "1");
    const dt = sp.get("date") || "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(dt)) { setDate(dt); setStripStart(mondayOf(parseYmd(dt))); }
    if (sp.get("sort") === "desc") setSort("desc");
    setPage(Math.max(1, parseInt(sp.get("page") || "1", 10) || 1));
    setReady(true);
  }, []);

  /* --- 2. Ghi bộ lọc lên địa chỉ trang --- */
  useEffect(() => {
    if (!ready) return;
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (type) sp.set("type", type);
    if (room) sp.set("room", room);
    if (judge) sp.set("judge", judge);
    if (postponed) sp.set("status", "postponed");
    if (online) sp.set("online", "1");
    if (date) sp.set("date", date);
    if (sort === "desc") sp.set("sort", "desc");
    if (page > 1) sp.set("page", String(page));
    const qs = sp.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [ready, q, type, room, judge, postponed, online, date, sort, page]);

  /* --- 3. Danh sách phiên tòa --- */
  useEffect(() => {
    if (!ready) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      setError("");
      const sp = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE), sort });
      if (q) sp.set("q", q);
      if (type) sp.set("type", type);
      if (room) sp.set("room", room);
      if (judge) sp.set("judge", judge);
      if (postponed) sp.set("status", "postponed");
      if (online) sp.set("online", "1");
      if (date) { sp.set("from", date); sp.set("to", date); } else sp.set("from", todayKey);
      try {
        const res = await fetch(`/api/hearings?${sp}`, { signal: ctrl.signal });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Không tải được dữ liệu.");
        setItems(data.items);
        setTotal(data.total);
        setPages(data.pages);
        setLoaded(true);
        setLoading(false);
      } catch (e) {
        if ((e as Error).name !== "AbortError") { setError((e as Error).message); setLoading(false); }
      }
    }, q ? 300 : 0);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [ready, q, type, room, judge, postponed, online, date, sort, page, todayKey]);

  /* --- 4. Số phiên theo từng ngày cho dải chọn ngày (cùng bộ lọc, trừ ngày) --- */
  const stripKey = ymd(stripStart);
  useEffect(() => {
    if (!ready) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      const sp = new URLSearchParams({ from: stripKey, to: ymd(addDays(parseYmd(stripKey), STRIP_DAYS - 1)) });
      if (q) sp.set("q", q);
      if (type) sp.set("type", type);
      if (room) sp.set("room", room);
      if (judge) sp.set("judge", judge);
      if (postponed) sp.set("status", "postponed");
      if (online) sp.set("online", "1");
      try {
        const res = await fetch(`/api/hearings/days?${sp}`, { signal: ctrl.signal });
        if (!res.ok) return; // lỗi hoặc bị giới hạn tốc độ: giữ số cũ, không báo lỗi vì đây chỉ là phần phụ
        const data = await res.json();
        setCounts(data.days || {});
        setCountsReady(true);
      } catch { /* bỏ qua */ }
    }, q ? 400 : 100);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [ready, stripKey, q, type, room, judge, postponed, online]);

  /* --- 5. Số liệu đầu trang (không phụ thuộc bộ lọc): phiên hôm nay, phiên từ hôm nay trở đi --- */
  useEffect(() => {
    const ctrl = new AbortController();
    const opts = { signal: ctrl.signal };
    fetch(`/api/hearings/days?${new URLSearchParams({ from: todayKey, to: todayKey })}`, opts)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (data) setTodayCount(data.days?.[todayKey] ?? 0); })
      .catch(() => { /* bỏ qua */ });
    fetch(`/api/hearings?${new URLSearchParams({ page: "1", limit: "1", sort: "asc", from: todayKey })}`, opts)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (data && typeof data.total === "number") setUpcoming(data.total); })
      .catch(() => { /* bỏ qua */ });
    return () => ctrl.abort();
  }, [todayKey]);

  /* --- 6. Chiều cao thanh menu (để tiêu đề ngày dính ngay dưới nó) --- */
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>('nav[aria-label="Menu chính"]');
    if (!nav) return;
    const set = () => setNavH(Math.round(nav.getBoundingClientRect().height));
    set();
    const ro = new ResizeObserver(set);
    ro.observe(nav);
    return () => ro.disconnect();
  }, []);

  /* --- 7. Phím tắt: "/" vào ô tìm kiếm --- */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
      if (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); searchRef.current?.focus(); searchRef.current?.select(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // Ký hiệu màu theo loại án lấy từ danh mục do quản trị cấu hình (mặc định xám nếu chưa khai báo)
  const typeColorMap = useMemo(() => Object.fromEntries((facets?.caseTypes || []).map((t) => [t.code, t.color])), [facets]);
  const typeColor = (code: string | null) => resolveColor(code ? typeColorMap[code] : null);

  const change = useCallback(<T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPage(1); }, []);
  const pickDate = (v: string) => {
    setDate(v); setPage(1);
    if (v) {
      const k = parseYmd(v);
      const s = parseYmd(stripKey);
      if (k < s || k > addDays(s, STRIP_DAYS - 1)) setStripStart(mondayOf(k)); // ngày chọn nằm ngoài lịch → dời lịch tới tuần đó
    }
  };
  const shiftStrip = (n: number) => setStripStart((s) => addDays(s, n));
  const resetAll = () => { setQ(""); setType(""); setRoom(""); setJudge(""); setPostponed(false); setOnline(false); setDate(""); setPage(1); setStripStart(mondayOf(today)); };

  const filters = [
    q && { k: "q", text: `“${q}”`, clear: () => setQ("") },
    type && { k: "type", text: facets?.caseTypes.find((t) => t.code === type)?.label || type, clear: () => setType("") },
    room && { k: "room", text: room, clear: () => setRoom("") },
    judge && { k: "judge", text: `Người xử: ${judge}`, clear: () => setJudge("") },
    postponed && { k: "post", text: "Phiên bị hoãn", clear: () => setPostponed(false) },
    online && { k: "online", text: "Trực tuyến", clear: () => setOnline(false) },
    date && { k: "date", text: `Ngày ${vnDate(date)}`, clear: () => setDate("") },
  ].filter(Boolean) as { k: string; text: string; clear: () => void }[];
  const hasFilter = filters.length > 0;

  const goPage = (n: number) => { setPage(n); resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };

  // Gom kết quả theo ngày
  const groups = useMemo(() => {
    const out: { key: string; items: Hearing[] }[] = [];
    for (const h of items) {
      const g = out[out.length - 1];
      if (g && g.key === h.dateKey) g.items.push(h); else out.push({ key: h.dateKey, items: [h] });
    }
    return out;
  }, [items]);

  // Dải chọn ngày: 14 ô
  const stripDays = useMemo(() => Array.from({ length: STRIP_DAYS }, (_, i) => { const dt = addDays(parseYmd(stripKey), i); return { dt, key: ymd(dt) }; }), [stripKey]);
  const stripIsToday = stripKey === ymd(mondayOf(today));
  const activeCount = filters.length;
  // Tiêu đề lịch: "Tháng 10 – 11/2026"
  const monthLabel = (() => {
    const a = stripDays[0]?.dt, b = stripDays[stripDays.length - 1]?.dt;
    if (!a || !b) return "";
    if (a.getMonth() === b.getMonth()) return `Tháng ${a.getMonth() + 1}/${a.getFullYear()}`;
    return a.getFullYear() === b.getFullYear() ? `Tháng ${a.getMonth() + 1} – ${b.getMonth() + 1}/${b.getFullYear()}` : `Th${a.getMonth() + 1}/${a.getFullYear()} – Th${b.getMonth() + 1}/${b.getFullYear()}`;
  })();

  const dayTag = (key: string) => (key === todayKey ? "Hôm nay" : key === tomorrowKey ? "Ngày mai" : key === yesterdayKey ? "Hôm qua" : "");
  const summary = hasFilter ? "kết quả phù hợp" : date ? "phiên trong ngày" : "phiên từ hôm nay trở đi";
  const updatedText = facets?.lastUpdated ? new Date(facets.lastUpdated).toLocaleDateString("vi-VN") : "—";

  return (
    <main className="mx-auto max-w-[1360px] overflow-x-clip px-4 py-6 sm:py-8">
      <ScrollEffects />

      {/* ---------- Đầu trang gọn: tiêu đề + 3 số liệu ---------- */}
      <header aria-labelledby="tieu-de">
        <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3">
          <h1 id="tieu-de" className="font-serif text-[32px] font-black leading-none tracking-tight sm:text-[40px]">{site.pageTitle}</h1>
          <dl className="flex flex-wrap gap-x-8 gap-y-3">
            <Stat label="phiên hôm nay" value={todayCount ?? "—"} />
            <Stat label="phiên sắp tới" value={upcoming ?? "—"} />
            <Stat label="cập nhật" value={updatedText} />
          </dl>
        </div>
        <div className="hr-draw mt-3 h-1 bg-ink" aria-hidden />
      </header>

      {error && <p role="alert" className="mt-4 border-4 border-accent bg-paper p-3.5 text-[15px] font-semibold text-accent">{error}</p>}

      {/* Hai cột từ 1024px: bộ lọc (dính khi cuộn) | kết quả */}
      <div className="mt-5 lg:grid lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        {/* ================= CỘT TRÁI: tìm kiếm + bộ lọc ================= */}
        <aside
          aria-label="Tìm kiếm và bộ lọc"
          className="no-print lg:sticky lg:top-[var(--stick)] lg:max-h-[calc(100vh_-_var(--stick)_-_16px)] lg:overflow-y-auto lg:pb-1.5 lg:pr-1.5"
          style={{ "--stick": `${navH + 16}px` } as CSSProperties}
        >
          <div className="hr-slab border-2 border-ink bg-white">
            {/* Ô tìm kiếm */}
            <div className="p-3">
              <div className="hr-searchbox relative border-2 border-ink bg-white">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink"><Ico d={P.search} className="h-5 w-5" /></span>
                <input
                  id="q" ref={searchRef} type="search" value={q} autoComplete="off" aria-label="Tìm kiếm phiên tòa theo tên đương sự, số hồ sơ hoặc người xử"
                  placeholder="Tên đương sự, số hồ sơ, người xử…"
                  onChange={(e) => change(setQ)(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Escape" && q) { e.preventDefault(); change(setQ)(""); } }}
                  className="hr-search h-11 w-full border-0 bg-transparent pl-10 pr-12 text-base font-medium text-ink placeholder:font-normal placeholder:text-neutral-500 focus-visible:outline-none"
                />
                {q ? (
                  <button type="button" onClick={() => { change(setQ)(""); searchRef.current?.focus(); }} className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-ink transition-colors hover:text-accent" aria-label="Xóa từ khóa"><Ico d={P.x} className="h-5 w-5" /></button>
                ) : (
                  <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 border border-neutral-400 px-1.5 py-0.5 font-mono text-xs text-neutral-500 lg:block" aria-hidden>/</kbd>
                )}
              </div>
            </div>

            {/* Điện thoại: nút mở/đóng khối lọc (trên máy tính khối lọc luôn hiện) */}
            <button type="button" onClick={() => setFiltersOpen((v) => !v)} aria-expanded={filtersOpen} aria-controls="hr-filters"
              className="flex min-h-[48px] w-full items-center justify-between border-t border-rule px-3.5 text-[15px] font-bold lg:hidden">
              <span>Chọn ngày và bộ lọc{activeCount > 0 && <span className="ml-2 bg-ink px-1.5 py-0.5 text-xs text-paper">{activeCount}</span>}</span>
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} className={`h-4 w-4 transition-transform duration-200 ${filtersOpen ? "rotate-180" : ""}`} aria-hidden><path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </button>

            <div id="hr-filters" className={`${filtersOpen ? "block" : "hidden"} lg:block`}>
              {/* Ngày xét xử: lịch 2 tuần, mỗi ô ghi số phiên */}
              <section className="border-t border-rule p-3" aria-label="Chọn ngày xét xử">
                <div className="flex items-center justify-between gap-2">
                  <h2 className={label}>Ngày xét xử</h2>
                  <button type="button" onClick={() => pickDate("")} aria-pressed={date === ""} className={`${pill} ${date === "" ? pillOn : pillOff}`}>Tất cả từ hôm nay</button>
                </div>
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <p className="text-[15px] font-bold">{ready ? monthLabel : "\u00a0"}</p>
                  <div className="flex items-center gap-1.5">
                    {!stripIsToday && <button type="button" onClick={() => setStripStart(mondayOf(today))} className={`${pill} ${pillOff}`}>Hôm nay</button>}
                    <button type="button" onClick={() => shiftStrip(-7)} className={calBtn} aria-label="Lùi 1 tuần"><Ico d={P.left} /></button>
                    <button type="button" onClick={() => shiftStrip(7)} className={calBtn} aria-label="Tiến 1 tuần"><Ico d={P.right} /></button>
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-7 gap-1 text-center font-mono text-[11px] font-bold uppercase text-[var(--muted)]" aria-hidden>
                  {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((w) => <span key={w}>{w}</span>)}
                </div>
                <div className="mt-1 grid grid-cols-7 gap-1" role="group" aria-label="Chọn ngày">
                  {!ready && Array.from({ length: STRIP_DAYS }).map((_, i) => <i key={`s${i}`} className="block h-[48px] animate-pulse bg-neutral-200" aria-hidden />)}
                  {ready && stripDays.map(({ dt, key }) => {
                    const n = counts[key];
                    const on = date === key;
                    const isToday = key === todayKey;
                    const empty = countsReady && !n;
                    return (
                      <button
                        key={key} type="button" onClick={() => pickDate(on ? "" : key)} aria-pressed={on} data-empty={empty ? "1" : "0"}
                        aria-label={`${WEEKDAY_LONG[dt.getDay()]} ${vnDate(key)}: ${n ?? 0} phiên${isToday ? ", hôm nay" : ""}`}
                        className={`hr-tile flex h-[48px] min-w-0 flex-col items-center justify-center border-2 p-0 ${on ? "border-ink bg-accent text-white" : `${isToday ? "border-accent" : "border-rule"} bg-white`}`}
                      >
                        <span className="block text-lg font-extrabold leading-5 tabular-nums">{pad(dt.getDate())}</span>
                        <span className={`block text-[11px] font-medium leading-4 tabular-nums ${on ? "text-white" : "text-[var(--muted)]"}`}>{!countsReady ? "·" : n ? n : "–"}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-1.5 text-[11px] text-[var(--muted)]">Số dưới mỗi ngày = số phiên · viền đỏ = hôm nay</p>
                <div className="mt-2">
                  <DatePicker id="filter-date" value={date} onChange={pickDate} aria-label="Chọn một ngày khác" placeholder="Chọn ngày khác…" className={field} wrapperClassName="w-full" />
                </div>
              </section>

              {/* Loại án */}
              <section className="border-t border-rule p-3" aria-label="Loại án">
                <h2 className={label}>Loại án</h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {facets?.caseTypes.map((t) => {
                    const on = type === t.code;
                    return (
                      <button key={t.code} type="button" onClick={() => change(setType)(on ? "" : t.code)} aria-pressed={on} title={t.label} className={`${pill} ${on ? pillOn : pillOff}`}>
                        <span className="h-2.5 w-2.5 shrink-0" style={{ backgroundColor: typeColor(t.code) }} aria-hidden />{t.code}
                      </button>
                    );
                  })}
                  {!facets && <span className="text-[15px] text-[var(--muted)]">Đang tải…</span>}
                </div>
              </section>

              {/* Phòng xử, người xử, công tắc nhanh */}
              <section className="space-y-2 border-t border-rule p-3" aria-label="Phòng xử và người xử">
                <select id="f-room" aria-label="Phòng xử" value={room} onChange={(e) => change(setRoom)(e.target.value)} className={`${field} cursor-pointer`}>
                  <option value="">Tất cả phòng xử</option>
                  {facets?.rooms.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
                <select id="f-judge" aria-label="Người xử" value={judge} onChange={(e) => change(setJudge)(e.target.value)} className={`${field} cursor-pointer`}>
                  <option value="">Tất cả người xử</option>
                  {facets?.judges.map((j) => <option key={j} value={j}>{j}</option>)}
                </select>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button type="button" onClick={() => change(setPostponed)(!postponed)} aria-pressed={postponed} className={`${pill} ${postponed ? "border-accent bg-accent text-white" : pillOff}`}>Phiên bị hoãn</button>
                  <button type="button" onClick={() => change(setOnline)(!online)} aria-pressed={online} className={`${pill} ${online ? pillOn : pillOff}`}>Trực tuyến</button>
                </div>
              </section>
            </div>
          </div>
        </aside>

        {/* ================= CỘT PHẢI: kết quả ================= */}
        <div className="mt-5 min-w-0 lg:mt-0">
          <section ref={resultsRef} className="hr-slab hr-clip scroll-mt-24 border-2 border-ink bg-white" aria-label="Danh sách phiên tòa" aria-busy={loading}>
            <div className="flex items-center justify-between gap-3 border-b-2 border-ink px-4 py-3 sm:px-6">
              <p className="text-base"><b className="font-serif text-3xl font-black tabular-nums">{!loaded ? "…" : total}</b> <span className="text-[var(--muted)]">{summary}</span></p>
              <button type="button" onClick={() => { setSort(sort === "asc" ? "desc" : "asc"); setPage(1); }} className="no-print inline-flex min-h-[44px] items-center gap-1.5 text-[15px] font-medium text-[var(--muted)] transition-colors hover:text-ink md:min-h-[40px]" aria-label="Đổi chiều sắp xếp theo ngày"><Ico d={P.sort} />{sort === "asc" ? "Gần nhất trước" : "Xa nhất trước"}</button>
            </div>
            {/* Bộ lọc đang áp dụng: nằm ở đầu kết quả (không làm cột bộ lọc bên trái dài ra). Mỗi thẻ bấm × để bỏ; "Xóa tất cả" ở cuối */}
            {hasFilter && (
              <div className="flex flex-wrap items-center gap-2 border-b border-rule bg-[#faf9f6] px-4 py-2.5 sm:px-6" aria-label="Bộ lọc đang áp dụng">
                <span className="text-sm text-[var(--muted)]">Đang lọc:</span>
                {filters.map((f) => (
                  <button key={f.k} type="button" onClick={() => { f.clear(); setPage(1); }} className="hr-hit inline-flex min-h-[30px] max-w-full items-center gap-1.5 bg-ink py-1 pl-2.5 pr-1.5 text-sm text-paper transition-colors hover:bg-accent" aria-label={`Bỏ bộ lọc: ${f.text}`}>
                    <span className="truncate">{f.text}</span><Ico d={P.x} className="h-3.5 w-3.5 shrink-0" />
                  </button>
                ))}
                <button type="button" onClick={resetAll} className="ml-auto min-h-[36px] px-1 text-sm font-medium underline decoration-accent decoration-2 underline-offset-4 hover:text-accent">Xóa tất cả</button>
              </div>
            )}
            <div className="hr-loadbar no-print" style={{ opacity: loading && loaded ? 1 : 0 }} aria-hidden />

            {!loaded && loading ? (
              <ul aria-hidden>{Array.from({ length: 5 }).map((_, i) => <SkeletonRow key={i} i={i} />)}</ul>
            ) : items.length === 0 ? (
              <div className="px-4 py-14 text-center">
                <p className="font-serif text-2xl font-bold">Không tìm thấy phiên tòa nào</p>
                <p className="mx-auto mt-2 max-w-md text-base text-[var(--muted)]">
                  {facets?.dateRange.from ? `Dữ liệu hiện có từ ${vnDate(facets.dateRange.from)} đến ${vnDate(facets.dateRange.to!)}.` : "Thử đổi từ khóa hoặc bộ lọc khác."}
                </p>
                {hasFilter && <button type="button" onClick={resetAll} className="mt-5 min-h-[44px] border border-ink bg-ink px-6 font-mono text-xs uppercase tracking-widest text-paper transition-colors hover:border-accent hover:bg-accent">Xóa bộ lọc</button>}
              </div>
            ) : (
              <div className="hr-fade" data-busy={loading ? "1" : "0"}>
                {groups.map((g) => {
                  const dt = parseYmd(g.key);
                  const tag = dayTag(g.key);
                  const n = counts[g.key] ?? g.items.length;
                  return (
                    <div key={`${g.key}-${page}`}>
                      <div className="sticky z-10 flex items-baseline gap-3 border-b border-ink bg-[#f6f5f1] px-4 py-3 sm:px-6" style={{ top: navH }}>
                        <h3 className="text-base font-bold">
                          {tag && <span className={`mr-2.5 font-mono text-[13px] font-bold uppercase tracking-wider ${tag === "Hôm nay" ? "text-accent" : "text-[var(--muted)]"}`}>{tag}</span>}
                          {WEEKDAY_LONG[dt.getDay()]}, {vnDate(g.key)}
                        </h3>
                        <span className="ml-auto shrink-0 text-[15px] text-[var(--muted)]">{n} phiên</span>
                      </div>
                      <ul>
                        {g.items.map((h, i) => <HearingRow key={h._id} h={h} index={i} color={typeColor(h.caseTypeCode)} />)}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* ---------- Phân trang ---------- */}
          {pages > 1 && (
            <nav className="no-print mt-6 flex flex-wrap items-center justify-center gap-1.5" aria-label="Phân trang">
              <button type="button" disabled={page <= 1} onClick={() => goPage(page - 1)} className="flex min-h-[44px] items-center gap-1 border border-ink bg-ink px-4 font-mono text-xs uppercase tracking-widest text-paper transition-colors hover:bg-paper hover:text-ink disabled:opacity-30 disabled:hover:bg-ink disabled:hover:text-paper"><Ico d={P.left} className="h-3.5 w-3.5" />Trước</button>
              {pageList(page, pages).map((n, i) => n === "…"
                ? <span key={`e${i}`} className="px-1 font-mono text-sm text-[var(--muted)]" aria-hidden>…</span>
                : <button key={n} type="button" onClick={() => goPage(n)} aria-current={n === page ? "page" : undefined} className={`flex h-11 min-w-[44px] items-center justify-center border border-ink px-2 font-mono text-sm transition-colors ${n === page ? "bg-ink text-paper" : "bg-paper hover:bg-ink hover:text-paper"}`}>{n}</button>)}
              <button type="button" disabled={page >= pages} onClick={() => goPage(page + 1)} className="flex min-h-[44px] items-center gap-1 border border-ink bg-ink px-4 font-mono text-xs uppercase tracking-widest text-paper transition-colors hover:bg-paper hover:text-ink disabled:opacity-30 disabled:hover:bg-ink disabled:hover:text-paper">Sau<Ico d={P.right} className="h-3.5 w-3.5" /></button>
            </nav>
          )}
        </div>
      </div>
    </main>
  );
}