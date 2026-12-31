"use client";

import { isBoard } from "@/lib/boards";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useAdminKey } from "../../AdminShell";
import Pagination, { type Paging } from "@/components/Pagination";
import { useDialog } from "../../AdminDialog";
import { mediaUrl } from "@/lib/media";
import "./card.css";

/* ------------------------------------------------------------------ */
/*  Kiểu dữ liệu & hằng số                                              */
/* ------------------------------------------------------------------ */
type Cat = { _id: string; key: string; label: string; cardCount?: number };
type Att = { url: string; name: string; caption?: string; type: "pdf" | "image" | "video" | "doc" };
type Priority = "normal" | "notice" | "urgent";
type Card = { _id: string; seq?: number; categoryKey: string; title: string; caption?: string; imageUrl?: string; linkUrl?: string; attachments?: Att[]; slideSeconds?: number; order: number; active: boolean; createdAt?: string; priority?: Priority; expiresAt?: string | null };
type Form = { id: string | null; categoryKey: string; title: string; caption: string; linkUrl: string; attachments: Att[]; slideSeconds: string; order: string; active: boolean; priority: Priority; expiresAt: string };
type Status = "" | "active" | "hidden";
type Sort = "order" | "new" | "old" | "title";
type View = "table" | "grid";
type Job = { name: string; state: "wait" | "run" | "ok" | "err"; msg?: string; pct?: number };
type Pending = { id: string; name: string; pct?: number };
type Item = { id: string; file: File; title: string; preview: string };

const SIZES = [24, 48, 96];
const MAX_FILES = 30; // khớp giới hạn của API (cleanAttachments)
const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.mp4,.m4v,.webm,.mov,image/*,video/*";
const FILE_MAX = 15 * 1024 * 1024; // khớp API: ảnh, PDF, Word, Excel
const VIDEO_MAX = 150 * 1024 * 1024; // khớp API: video
const isVideoFile = (f: File) => f.type.startsWith("video/") || /\.(mp4|m4v|webm|mov)$/i.test(f.name);
const VIEW_KEY = "bt-card-view-v3"; // đổi khóa để mọi người quay về mặc định "danh sách"
const TYPE_LABEL: Record<Att["type"], string> = { pdf: "PDF", image: "ẢNH", video: "VIDEO", doc: "DOC" };

const btnPrimary = "inline-flex items-center justify-center rounded-lg font-semibold transition-all duration-200 active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-40 min-h-[36px] gap-1.5 bg-ink px-3.5 text-sm text-paper hover:bg-accent";
const btnGhost = "inline-flex items-center justify-center rounded-lg font-semibold transition-all duration-200 active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-40 min-h-[36px] gap-1.5 border border-neutral-200 bg-white px-3.5 text-sm hover:border-neutral-400 hover:bg-neutral-50";
const btnSm = "inline-flex items-center justify-center rounded-lg font-semibold transition-all duration-200 active:scale-[.97] disabled:cursor-not-allowed disabled:opacity-40 min-h-[30px] gap-1 border border-neutral-200 bg-white px-2.5 text-xs hover:border-neutral-400";
const iconBtn = "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white transition-all hover:border-neutral-400 active:scale-95 disabled:cursor-not-allowed disabled:opacity-30";
const input = "w-full rounded-lg border border-neutral-200 bg-white px-3 text-sm transition-all placeholder:text-neutral-400 focus:border-neutral-500 focus:outline-none focus:ring-4 focus:ring-ink/5";
const labelCls = "block text-sm font-semibold text-[var(--ink)]";
const hint = "mt-1 text-xs text-[var(--muted)]";

/* ---------- Mức độ thông báo (Bình thường / Lưu ý / Khẩn) ---------- */
const LEVELS: { v: Priority; label: string; hint: string }[] = [
  { v: "normal", label: "Bình thường", hint: "Card thường" },
  { v: "notice", label: "Lưu ý", hint: "Khung viền kép" },
  { v: "urgent", label: "Khẩn", hint: "Khung đỏ + dải đầu trang" },
];
const vnDate = (d: string | number | Date) => new Date(new Date(d).getTime() + 7 * 3600_000).toISOString().slice(0, 10); // yyyy-mm-dd theo giờ Việt Nam
const dm = (iso: string) => vnDate(iso).slice(5).split("-").reverse().join("/"); // dd/mm

/** Mô tả tính năng thu vào dấu "?": rê chuột hoặc bấm để đọc */
function Help({ children }: { children: React.ReactNode }) {
  return (
    <span className="bt-help" tabIndex={0} aria-label="Giải thích">
      ?<span role="tooltip" className="bt-pop">{children}</span>
    </span>
  );
}

/** Nhãn nhỏ trong danh sách: Khẩn / Lưu ý / đến dd/mm / Hết hạn. Không có gì để báo thì không hiện. */
function PrioBadge({ c }: { c: { priority?: Priority; expiresAt?: string | null } }) {
  const p = c.priority;
  const expired = !!c.expiresAt && new Date(c.expiresAt).getTime() < Date.now();
  if ((!p || p === "normal") && !expired) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 align-middle">
      {p === "urgent" && <span className="bg-accent px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">Khẩn</span>}
      {p === "notice" && <span className="bg-ink px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-paper">Lưu ý</span>}
      {expired ? <span className="border border-neutral-400 px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--muted)]" title="Đã quá hạn nên không còn hiện trên bản tin">Hết hạn</span>
        : c.expiresAt ? <span className="font-mono text-[10px] text-[var(--muted)]">đến {dm(c.expiresAt)}</span> : null}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Hàm tiện ích                                                        */
/* ------------------------------------------------------------------ */
const uid = () => Math.random().toString(36).slice(2, 10);
/** "Su-kien 2026_ảnh 01.jpg" → "Su kien 2026 ảnh 01" (tiêu đề tạm lấy từ tên tệp) */
const titleFromFile = (name: string) => name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
/** Ảnh dán từ clipboard có tên chung chung ("image.png") → không dùng làm tiêu đề */
const isGenericName = (name: string) => /^(image|screenshot|ảnh chụp màn hình)[\s\d._()-]*\.[a-z]+$/i.test(name.trim());
const naturalName = (a: string, b: string) => a.localeCompare(b, "vi", { numeric: true });
const hasFiles = (dt: DataTransfer | null) => !!dt && Array.from(dt.types || []).includes("Files");
const fmtSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Toàn bộ ảnh/tệp của card theo thứ tự hiển thị. Card cũ có ảnh chính (imageUrl) riêng thì đưa lên đầu;
 *  mô tả chung của card cũ được chuyển thành mô tả của ảnh đầu tiên (mỗi ảnh giờ có mô tả riêng). */
const mediaOf = (c: { imageUrl?: string; caption?: string; attachments?: Att[] }): Att[] => {
  const list = c.attachments || [];
  const all: Att[] = c.imageUrl && !list.some((a) => a.url === c.imageUrl) ? [{ url: c.imageUrl, name: "", type: "image" }, ...list] : list;
  return c.caption && all.length && !all[0].caption ? [{ ...all[0], caption: c.caption }, ...all.slice(1)] : all;
};
/** Nhãn ngắn về nội dung card: 1 tệp → loại tệp; nhiều tệp → "N tệp" (kèm ▶ nếu có video) */
const mediaBadge = (c: { imageUrl?: string; caption?: string; attachments?: Att[] }) => {
  const m = mediaOf(c);
  if (!m.length) return "";
  if (m.length === 1) return TYPE_LABEL[m[0].type];
  return `${m.length} tệp${m.some((a) => a.type === "video") ? " ▶" : ""}`;
};
/** Ảnh bìa = ảnh đầu tiên trong danh sách */
const coverOf = (c: { imageUrl?: string; attachments?: Att[] }) => mediaOf(c).find((a) => a.type === "image")?.url || "";

/** "18/12 · 14:32" theo giờ Việt Nam: thời điểm card được thêm vào */
const addedAt = (iso?: string) => {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 7 * 3600_000).toISOString();
  return `${d.slice(8, 10)}/${d.slice(5, 7)} · ${d.slice(11, 16)}`;
};
/** Vừa thêm trong 24 giờ qua */
const isFresh = (iso?: string) => !!iso && Date.now() - new Date(iso).getTime() < 24 * 3600_000;
/** Tên tệp gốc của card: "lich-xet-xu-thang-12.pdf" (nhiều tệp thì thêm "+2 tệp") */
const fileLine = (c: { imageUrl?: string; caption?: string; attachments?: Att[] }) => {
  const m = mediaOf(c);
  if (!m.length) return "";
  const first = m[0].name || "";
  return m.length > 1 ? `${first || "Tệp 1"} +${m.length - 1} tệp` : first;
};

/** Chạy tối đa `n` việc song song, giữ nguyên thứ tự kết quả */
async function pool<T, R>(items: T[], n: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

/* ------------------------------------------------------------------ */
/*  Biểu tượng (SVG nội tuyến, không cần thư viện)                       */
/* ------------------------------------------------------------------ */
const PATHS = {
  plus: "M12 5v14M5 12h14",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  x: "M18 6 6 18M6 6l12 12",
  edit: "M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z",
  trash: "M3 6h18M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2",
  copy: "M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1",
  upload: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
  left: "M15 18l-6-6 6-6",
  right: "M9 18l6-6-6-6",
  up: "M18 15l-6-6-6 6",
  down: "M6 9l6 6 6-6",
  star: "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  eye: "M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z",
  eyeOff: "M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22",
  image: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3zM21 15l-5-5L5 21",
  link: "M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71",
  grip: "M9 5h.01M9 12h.01M9 19h.01M15 5h.01M15 12h.01M15 19h.01",
} as const;
type IconName = keyof typeof PATHS;

function Icon({ n, size = 16, sw = 2 }: { n: IconName; size?: number; sw?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={n === "grip" ? 3 : sw} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
      <path d={PATHS[n]} />
    </svg>
  );
}

const Spinner = () => <span className="inline-block h-4 w-4 shrink-0 animate-spin border-2 border-current border-t-transparent" aria-hidden="true" />;

/* ------------------------------------------------------------------ */
/*  Thành phần nhỏ                                                      */
/* ------------------------------------------------------------------ */
function Thumb({ card, className = "", showName = false }: { card: { imageUrl?: string; attachments?: Att[]; title: string }; className?: string; showName?: boolean }) {
  const [bad, setBad] = useState(false);
  const src = coverOf(card);
  const media = mediaOf(card);
  const video = !src ? media.find((a) => a.type === "video") : undefined;
  useEffect(() => setBad(false), [src]);
  if (src && !bad) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={mediaUrl(src)} alt="" loading="lazy" onError={() => setBad(true)} className={`object-cover ${className}`} />;
  }
  if (video) {
    return (
      <div className={`relative overflow-hidden bg-black ${className}`}>
        <video src={`${mediaUrl(video.url)}#t=0.1`} muted playsInline preload="metadata" className="pointer-events-none h-full w-full object-cover" />
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-2xl text-white/90 drop-shadow">▶</span>
      </div>
    );
  }
  const fname = showName ? media[0]?.name : "";
  return (
    <div className={`flex flex-col items-center justify-center gap-1.5 bg-ink px-3 text-center font-mono text-[10px] font-bold text-paper ${className}`}>
      <span>{media[0] ? TYPE_LABEL[media[0].type] : "TRỐNG"}</span>
      {fname && <span className="line-clamp-2 break-all text-[11px] font-medium normal-case leading-snug text-paper/80">{fname}</span>}
    </div>
  );
}

function Switch({ on, onChange, label }: { on: boolean; onChange: () => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} title={on ? "Đang hiện — bấm để ẩn" : "Đang ẩn — bấm để hiện"} onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 scale-90 items-center rounded-full transition-colors ${on ? "bg-ink" : "bg-neutral-300"}`}>
      <span className={`absolute h-5 w-5 rounded-full bg-white shadow transition-all duration-200 ${on ? "left-[22px]" : "left-[2px]"}`} />
    </button>
  );
}

/** Vùng nhận tệp: kéo thả vào bất kỳ chỗ nào trong vùng, hoặc gọi open() để mở hộp chọn tệp */
function DropArea({ onFiles, disabled, className = "", overlay, children }: {
  onFiles: (f: File[]) => void; disabled?: boolean; className?: string; overlay?: string; children: (open: () => void, over: boolean) => React.ReactNode;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const [over, setOver] = useState(false);
  return (
    <div
      className={`relative ${className}`}
      onDragEnter={(e) => { if (!hasFiles(e.dataTransfer)) return; depth.current++; if (!disabled) setOver(true); }}
      onDragLeave={(e) => { if (!hasFiles(e.dataTransfer)) return; depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); }}
      onDragOver={(e) => { if (hasFiles(e.dataTransfer)) e.preventDefault(); }}
      onDrop={(e) => { if (!hasFiles(e.dataTransfer)) return; e.preventDefault(); depth.current = 0; setOver(false); if (!disabled) onFiles(Array.from(e.dataTransfer.files)); }}
    >
      <input ref={ref} type="file" multiple accept={ACCEPT} className="hidden" onChange={(e) => { onFiles(Array.from(e.target.files || [])); e.target.value = ""; }} />
      {children(() => ref.current?.click(), over)}
      {over && overlay && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center border-2 border-dashed border-ink bg-paper/90 text-sm font-bold">{overlay}</div>
      )}
    </div>
  );
}

/** Khung trượt từ bên phải (dùng cho form sửa card và hộp nhập hàng loạt) */
function Drawer({ title, onClose, footer, headerExtra, size = "max-w-2xl", children }: { title: string; onClose: () => void; footer: React.ReactNode; headerExtra?: React.ReactNode; size?: string; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 bt-fade flex justify-end bg-black/50" onMouseDown={(e) => e.target === e.currentTarget && onClose()} role="dialog" aria-modal="true" aria-label={title}>
      <div className={`cd-drawer flex h-full w-full ${size} flex-col overflow-hidden bg-paper shadow-2xl sm:rounded-l-2xl`}>
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-neutral-300 px-5 py-3">
          <h2 className="font-serif text-xl font-bold">{title}</h2>
          <div className="flex items-center gap-2">
            {headerExtra}
            <button type="button" className={iconBtn} onClick={onClose} aria-label="Đóng" title="Đóng (Esc)"><Icon n="x" /></button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">{children}</div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-neutral-300 bg-[var(--page)] px-5 py-3">{footer}</div>
      </div>
    </div>
  );
}

/** Nhóm nút thao tác của một card (dùng chung cho bảng và lưới) */
/* ------------------------------------------------------------------ */
/*  Trang chính                                                         */
/* ------------------------------------------------------------------ */
function CardsInner() {
  const { key: adminKey } = useAdminKey();
  const { confirm, toast } = useDialog();
  const params = useSearchParams();

  const [cats, setCats] = useState<Cat[]>([]);
  const [items, setItems] = useState<Card[]>([]);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({ all: 0, hidden: 0 });
  const [loading, setLoading] = useState(true);
  const [fetching, setFetching] = useState(false);

  const [filter, setFilter] = useState(params.get("category") || "");
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [status, setStatus] = useState<Status>("");
  const [sort, setSort] = useState<Sort>("order");
  const [view, setView] = useState<View>("table");
  const [folded, setFolded] = useState<Set<string>>(new Set()); // các khối menu đang gập
  const toggleFold = (k: string) => setFolded((s) => { const n = new Set(s); if (!n.delete(k)) n.add(k); return n; });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(SIZES[0]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const lastSel = useRef(-1);

  const [form, setForm] = useState<Form | null>(null);
  const [formInit, setFormInit] = useState("");
  const [saving, setSaving] = useState(false);
  const [pending, setPending] = useState<Pending[]>([]);
  const [importFiles, setImportFiles] = useState<File[] | null>(null); // null = đóng
  const [bulkTarget, setBulkTarget] = useState("");
  const [dragging, setDragging] = useState(false);

  const titleRef = useRef<HTMLInputElement>(null);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);

  const uploading = pending.length > 0;
  const headers = useCallback((json = false) => ({ "x-admin-key": adminKey, ...(json ? { "Content-Type": "application/json" } : {}) }), [adminKey]);
  // Hòa giải viên, Thông tin Tòa án, Biểu mẫu là "bảng thông tin": nội dung riêng, không nhận card
  const cardCats = useMemo(() => cats.filter((c) => !isBoard(c.key)), [cats]);
  const defaultCat = (k: string) => (k && !isBoard(k) ? k : cardCats[0]?.key || "");
  const catLabel = useCallback((k: string) => cats.find((c) => c.key === k)?.label || k, [cats]);
  const totalCards = useMemo(() => cats.reduce((s, c) => s + (c.cardCount || 0), 0), [cats]);

  // Nhớ kiểu hiển thị (lưới/bảng) cho lần sau
  useEffect(() => {
    try { const v = localStorage.getItem(VIEW_KEY); if (v === "table" || v === "grid") setView(v); } catch { /* bỏ qua */ }
  }, []);
  const changeView = (v: View) => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* bỏ qua */ } };

  // Gõ xong 300ms mới tìm, tránh gọi máy chủ mỗi phím
  useEffect(() => {
    const t = setTimeout(() => { setDq(q.trim()); setPage(1); setSelected(new Set()); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const loadCats = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/bulletin/categories", { headers: headers() });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setCats(d.items);
    } catch (e) {
      toast.error((e as Error).message || "Không tải được danh mục.");
    }
  }, [headers, toast]);

  // Mỗi lần đổi bộ lọc/trang chỉ nạp đúng 1 trang card từ máy chủ; hủy yêu cầu cũ nếu có yêu cầu mới
  const abortRef = useRef<AbortController | null>(null);
  const loadCards = useCallback(async () => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setFetching(true);
    try {
      const sp = new URLSearchParams({ page: String(page), limit: String(pageSize), sort });
      if (filter) sp.set("category", filter);
      if (dq) sp.set("q", dq);
      if (status) sp.set("status", status);
      const r = await fetch(`/api/admin/bulletin/cards?${sp}`, { headers: headers(), signal: ac.signal });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setItems(d.items);
      setTotal(d.total);
      setStats(d.stats);
      if (d.page !== page) setPage(d.page);
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error((e as Error).message || "Không tải được card.");
    } finally {
      if (abortRef.current === ac) { setFetching(false); setLoading(false); }
    }
  }, [headers, filter, dq, status, sort, page, pageSize, toast]);

  useEffect(() => { loadCats(); }, [loadCats]);
  useEffect(() => { loadCards(); }, [loadCards]);
  const reload = useCallback(() => Promise.all([loadCats(), loadCards()]), [loadCats, loadCards]);

  const pickCategory = (k: string) => {
    setFilter(k); setPage(1); setSelected(new Set());
    window.history.replaceState(null, "", k ? `?category=${encodeURIComponent(k)}` : window.location.pathname);
  };

  /* ---------- Thao tác API ---------- */
  const call = async (method: string, body: unknown, fail: string) => {
    const r = await fetch("/api/admin/bulletin/cards", { method, headers: headers(true), body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || fail);
    return d;
  };

  // Tải lên bằng XMLHttpRequest để có phần trăm tiến trình. Gửi THẲNG tệp làm thân yêu cầu (tên tệp ở tiêu đề X-File-Name):
  // máy chủ ghi từng khúc xuống đĩa, video lớn không còn bị nạp cả vào RAM để bóc multipart như trước.
  // Có "canh chừng": đang tải mà 60 giây không thêm byte nào, hoặc gửi đủ rồi mà 2 phút máy chủ không trả lời → dừng và báo lỗi, không quay mãi.
  const upload = useCallback((file: File, onProgress?: (pct: number) => void): Promise<Att> => new Promise<Att>((resolve, reject) => {
    const video = isVideoFile(file);
    if (file.size === 0) return reject(new Error(`"${file.name}" là tệp rỗng.`));
    if (file.size > (video ? VIDEO_MAX : FILE_MAX)) return reject(new Error(`"${file.name}" vượt quá ${video ? "150MB" : "15MB"}.`));
    const xhr = new XMLHttpRequest();
    let watch: ReturnType<typeof setTimeout> | undefined;
    const arm = (ms: number, msg: string) => {
      clearTimeout(watch);
      watch = setTimeout(() => { reject(new Error(msg)); xhr.abort(); }, ms);
    };
    const stalled = `Tải "${file.name}" bị đứng — kiểm tra mạng rồi thử lại.`;
    xhr.open("POST", "/api/admin/bulletin/upload");
    for (const [k, v] of Object.entries(headers())) xhr.setRequestHeader(k, v);
    xhr.setRequestHeader("Content-Type", "application/octet-stream");
    xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
    xhr.upload.onprogress = (e) => {
      arm(60_000, stalled);
      if (e.lengthComputable && onProgress) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
    };
    xhr.upload.onload = () => { onProgress?.(100); arm(120_000, `Máy chủ không phản hồi sau khi nhận "${file.name}" — hãy kiểm tra máy chủ rồi thử lại.`); };
    xhr.onload = () => {
      clearTimeout(watch);
      let d: { url?: string; originalName?: string; fileType?: Att["type"]; error?: string } = {};
      try { d = JSON.parse(xhr.responseText); } catch { /* phản hồi không phải JSON */ }
      if (xhr.status >= 200 && xhr.status < 300 && d.url) resolve({ url: d.url, name: d.originalName || file.name, type: d.fileType || "doc" });
      else reject(new Error(d.error || `Tải "${file.name}" thất bại (mã ${xhr.status}).`));
    };
    xhr.onerror = () => { clearTimeout(watch); reject(new Error(`Mất kết nối khi tải "${file.name}".`)); };
    xhr.onabort = () => { clearTimeout(watch); reject(new Error(`Đã dừng tải "${file.name}".`)); };
    xhr.ontimeout = () => { clearTimeout(watch); reject(new Error(`Tải "${file.name}" quá lâu.`)); };
    arm(60_000, stalled);
    xhr.send(file);
  }), [headers]);

  const toggleActive = async (c: Card) => {
    setItems((p) => p.map((x) => (x._id === c._id ? { ...x, active: !x.active } : x))); // cập nhật ngay, lỗi thì nạp lại
    try { await call("PATCH", { id: c._id, active: !c.active }, "Không cập nhật được."); loadCards(); } catch (e) { toast.error((e as Error).message); loadCards(); }
  };

  const removeOne = async (c: Card) => {
    if (!(await confirm({ title: `Xóa card "${c.title}"?`, message: "Không thể hoàn tác.", tone: "danger", confirmText: "Xóa card" }))) return;
    try { await call("DELETE", { id: c._id }, "Không xóa được."); toast.success("Đã xóa card."); setSelected((s) => { const n = new Set(s); n.delete(c._id); return n; }); await reload(); } catch (e) { toast.error((e as Error).message); }
  };

  const duplicate = async (c: Card) => {
    const m = mediaOf(c);
    try {
      await call("POST", {
        categoryKey: c.categoryKey,
        title: `${c.title} (bản sao)`.slice(0, 300),
        caption: m.length ? "" : c.caption || "",
        imageUrl: m.find((a) => a.type === "image")?.url || "",
        linkUrl: c.linkUrl || "",
        attachments: m,
      }, "Không nhân bản được.");
      toast.success("Đã nhân bản card (nằm cuối danh mục).");
      await reload();
    } catch (e) { toast.error((e as Error).message); }
  };

  const bulk = async (action: "show" | "hide" | "move" | "delete") => {
    const ids = [...selected];
    if (!ids.length) return;
    try {
      if (action === "delete") {
        if (!(await confirm({ title: `Xóa ${ids.length} card đã chọn?`, message: "Không thể hoàn tác.", tone: "danger", confirmText: `Xóa ${ids.length} card` }))) return;
        await call("DELETE", { ids }, "Không xóa được.");
        toast.success(`Đã xóa ${ids.length} card.`);
      } else if (action === "move") {
        if (!bulkTarget) return toast.error("Hãy chọn danh mục muốn chuyển tới.");
        await call("PATCH", { ids, categoryKey: bulkTarget }, "Không chuyển được.");
        toast.success(`Đã chuyển ${ids.length} card sang "${catLabel(bulkTarget)}".`);
      } else {
        await call("PATCH", { ids, active: action === "show" }, "Không cập nhật được.");
        toast.success(action === "show" ? `Đã hiện ${ids.length} card.` : `Đã ẩn ${ids.length} card.`);
      }
      setSelected(new Set());
      await reload();
    } catch (e) { toast.error((e as Error).message); }
  };

  /* ---------- Form sửa / thêm (khung trượt bên phải) ---------- */
  const openForm = (f: Form) => { setForm(f); setFormInit(JSON.stringify(f)); };
  const blank = (): Form => ({ id: null, categoryKey: defaultCat(filter), title: "", caption: "", linkUrl: "", attachments: [], slideSeconds: "8", order: "", active: true, priority: "normal", expiresAt: "" });
  const fromCard = (c: Card): Form => { const m = mediaOf(c); return { id: c._id, categoryKey: c.categoryKey, title: c.title, caption: m.length ? "" : c.caption || "", linkUrl: c.linkUrl || "", attachments: m, slideSeconds: String(c.slideSeconds || 8), order: String(c.order), active: c.active, priority: c.priority || "normal", expiresAt: c.expiresAt ? vnDate(c.expiresAt) : "" }; };
  const dirty = !!form && JSON.stringify(form) !== formInit;

  const closeForm = useCallback(async () => {
    if (dirty && !(await confirm({ title: "Bỏ các thay đổi chưa lưu?", message: "Nội dung vừa sửa sẽ mất.", tone: "danger", confirmText: "Bỏ thay đổi", cancelText: "Tiếp tục sửa" }))) return;
    setForm(null);
  }, [dirty, confirm]);

  // Đang có thay đổi chưa lưu thì cảnh báo khi đóng tab / tải lại trang
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  // Chuyển qua lại giữa các card trong trang hiện tại mà không cần đóng khung
  const editIdx = form?.id ? items.findIndex((c) => c._id === form.id) : -1;
  const goCard = async (d: -1 | 1) => {
    const t = items[editIdx + d];
    if (!t) return;
    if (dirty && !(await confirm({ title: "Bỏ các thay đổi chưa lưu?", message: "Card đang sửa có thay đổi chưa lưu.", tone: "danger", confirmText: "Bỏ thay đổi", cancelText: "Ở lại" }))) return;
    openForm(fromCard(t));
  };

  const attCount = useRef(0);
  useEffect(() => { attCount.current = form?.attachments.length || 0; });

  const addAttachments = useCallback(async (files: File[]) => {
    if (!files.length) return;
    const room = MAX_FILES - attCount.current;
    if (room <= 0) return toast.error(`Mỗi card tối đa ${MAX_FILES} ảnh/tệp.`);
    const take = [...files].sort((a, b) => naturalName(a.name, b.name)).slice(0, room);
    if (take.length < files.length) toast.error(`Mỗi card tối đa ${MAX_FILES} ảnh/tệp — đã bỏ bớt ${files.length - take.length} tệp.`);
    const batch: Pending[] = take.map((f) => ({ id: uid(), name: f.name }));
    setPending((p) => [...p, ...batch]);
    const errs: string[] = [];
    // Dọn dòng "đang tải" theo id (KHÔNG so sánh đối tượng: mỗi lần cập nhật % là tạo đối tượng mới nên so sánh đối tượng sẽ không bao giờ khớp
    // → dòng "Đang lưu…" ở lại mãi và nút Lưu bị khóa dù tệp đã tải xong). Đặt trong finally để lỗi gì cũng được dọn.
    const ids = new Set(batch.map((b) => b.id));
    let res: (Att | null)[] = [];
    try {
      res = await pool(take, 3, async (f, k) => {
        try { return await upload(f, (pct) => setPending((p) => p.map((x) => (x.id === batch[k].id ? { ...x, pct } : x)))); } catch (e) { errs.push((e as Error).message); return null; }
      });
    } finally {
      setPending((p) => p.filter((x) => !ids.has(x.id)));
    }
    const added = res.filter((x): x is Att => !!x);
    if (added.length) {
      setForm((f) => {
        if (!f) return f;
        const list = [...f.attachments, ...added];
        let caption = f.caption;
        if (!f.attachments.length && f.caption.trim()) { list[0] = { ...list[0], caption: f.caption.trim() }; caption = ""; } // mô tả đã gõ trước đó thành mô tả của ảnh đầu
        const auto = isGenericName(added[0].name) ? "" : titleFromFile(added[0].name);
        return { ...f, attachments: list, caption, title: f.title || auto };
      });
    }
    if (errs.length) toast.error(errs.slice(0, 2).join(" · "));
  }, [upload, toast]);

  // Dán ảnh (Ctrl+V) khi khung đang mở
  const formOpen = !!form;
  useEffect(() => {
    if (!formOpen) return;
    const h = (e: ClipboardEvent) => {
      const fs = Array.from(e.clipboardData?.files || []);
      if (fs.length) { e.preventDefault(); addAttachments(fs); }
    };
    window.addEventListener("paste", h);
    return () => window.removeEventListener("paste", h);
  }, [formOpen, addAttachments]);

  const setAttCaption = (i: number, caption: string) => setForm((f) => (f ? { ...f, attachments: f.attachments.map((a, k) => (k === i ? { ...a, caption } : a)) } : f));
  const removeAtt = (i: number) => setForm((f) => (f ? { ...f, attachments: f.attachments.filter((_, k) => k !== i) } : f));
  const reorderAtt = (from: number, to: number) => setForm((f) => {
    if (!f || from === to || to < 0 || to >= f.attachments.length) return f;
    const a = [...f.attachments];
    const [m] = a.splice(from, 1);
    a.splice(to, 0, m);
    return { ...f, attachments: a };
  });

  const save = async (again = false) => {
    if (!form || saving || uploading) return;
    if (!form.categoryKey || isBoard(form.categoryKey)) return toast.error("Hãy chọn một menu nhận card.");
    if (!form.title.trim()) { titleRef.current?.focus(); return toast.error("Hãy nhập tiêu đề."); }
    setSaving(true);
    try {
      const atts = form.attachments;
      const body = { categoryKey: form.categoryKey, title: form.title, caption: atts.length ? "" : form.caption, linkUrl: form.linkUrl, imageUrl: atts.find((a) => a.type === "image")?.url || "", attachments: atts, slideSeconds: Math.min(120, Math.max(2, Number(form.slideSeconds) || 8)), order: form.order === "" ? undefined : Number(form.order), active: form.active, priority: form.priority, expiresAt: form.priority === "normal" ? "" : form.expiresAt };
      const d = await call(form.id ? "PATCH" : "POST", form.id ? { id: form.id, ...body } : body, "Không lưu được card.");
      // Máy chủ trả về bản ghi đã lưu: nếu thiếu ảnh/tệp so với lúc gửi thì báo lỗi và GIỮ form để không mất dữ liệu
      const saved: { caption?: string }[] = d.item?.attachments || [];
      if (atts.length && (saved.length !== atts.length || saved.filter((a) => a.caption).length !== atts.filter((a) => a.caption).length)) {
        throw new Error("Card đã lưu nhưng ảnh/tệp hoặc mô tả từng ảnh chưa được ghi. Hãy chép đủ file models/BulletinCard.js và cards/route.ts rồi khởi động lại server.");
      }
      // POST luôn tạo card ở trạng thái hiện → nếu muốn lưu nháp (ẩn) thì ẩn ngay sau khi tạo
      if (!form.id && !form.active && d.item?._id) await call("PATCH", { id: d.item._id, active: false }, "Đã tạo card nhưng chưa ẩn được.");
      toast.success(form.id ? "Đã lưu card." : "Đã thêm card.");
      if (again && !form.id) {
        openForm({ ...blank(), categoryKey: form.categoryKey });
        setTimeout(() => titleRef.current?.focus(), 60);
      } else setForm(null);
      await reload();
    } catch (e) { toast.error((e as Error).message); } finally { setSaving(false); }
  };

  // Ctrl/Cmd + S = lưu
  const saveRef = useRef(save);
  useEffect(() => { saveRef.current = save; });
  useEffect(() => {
    if (!formOpen) return;
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveRef.current(); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [formOpen]);

  /* ---------- Kéo thả tệp vào cả trang → mở hộp nhập hàng loạt ---------- */
  const busyRef = useRef(false);
  const canImportRef = useRef(false);
  useEffect(() => { busyRef.current = !!form || importFiles !== null; canImportRef.current = cats.length > 0; });
  useEffect(() => {
    let depth = 0;
    const enter = (e: DragEvent) => { if (!hasFiles(e.dataTransfer) || busyRef.current || !canImportRef.current) return; depth++; setDragging(true); };
    const leave = (e: DragEvent) => { if (!hasFiles(e.dataTransfer)) return; depth = Math.max(0, depth - 1); if (!depth) setDragging(false); };
    const over = (e: DragEvent) => { if (hasFiles(e.dataTransfer)) e.preventDefault(); };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e.dataTransfer)) return;
      e.preventDefault(); // không để trình duyệt mở tệp thả nhầm ra ngoài vùng nhận
      depth = 0; setDragging(false);
      if (busyRef.current || !canImportRef.current) return;
      const fs = Array.from(e.dataTransfer?.files || []);
      if (fs.length) setImportFiles(fs);
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    return () => { window.removeEventListener("dragenter", enter); window.removeEventListener("dragleave", leave); window.removeEventListener("dragover", over); window.removeEventListener("drop", drop); };
  }, []);

  /* ---------- Chọn nhiều (giữ Shift để chọn một dãy) ---------- */
  const pageIds = items.map((c) => c._id);
  const allOnPage = pageIds.length > 0 && pageIds.every((id) => selected.has(id));
  const toggleOne = (id: string, i: number, shift: boolean) => {
    const from = lastSel.current;
    lastSel.current = i;
    setSelected((s) => {
      const n = new Set(s);
      if (shift && from >= 0 && from < items.length) {
        const on = !s.has(id);
        for (let k = Math.min(from, i); k <= Math.max(from, i); k++) { if (on) n.add(items[k]._id); else n.delete(items[k]._id); }
      } else if (n.has(id)) n.delete(id); else n.add(id);
      return n;
    });
  };
  const shiftOf = (e: React.ChangeEvent<HTMLInputElement>) => (e.nativeEvent as MouseEvent).shiftKey === true;
  const toggleAll = () => setSelected((s) => { const n = new Set(s); if (allOnPage) pageIds.forEach((id) => n.delete(id)); else pageIds.forEach((id) => n.add(id)); return n; });

  const pager = { page, setPage, pageCount: Math.max(1, Math.ceil(total / pageSize)), pageSize, setPageSize: (n: number) => { setPageSize(n); setPage(1); }, sizes: SIZES, total, start: (page - 1) * pageSize, end: Math.min(total, page * pageSize), pageItems: items } as unknown as Paging;
  const hasFilter = !!(filter || dq || status);
  const clearFilters = () => { setQ(""); setDq(""); setStatus(""); pickCategory(""); };

  /* ---------- Giao diện ---------- */
  const bulkBtn = "inline-flex min-h-[32px] items-center justify-center gap-1.5 border border-paper/50 px-2.5 text-xs font-semibold text-paper transition-colors hover:bg-paper hover:text-ink disabled:cursor-not-allowed disabled:opacity-40";
  const ovBtn = "inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white/95 text-ink shadow-md transition-colors hover:bg-ink hover:text-paper";

  return (
    <div className={`w-full ${selected.size > 0 ? "pb-24" : ""}`}>
      {!loading && cats.length === 0 && (
        <p className="mt-6 border border-ink bg-paper p-5 text-sm">Chưa có menu nào. <Link href="/admin/ban-tin/danh-muc" className="font-semibold underline">Tạo menu bản tin</Link> trước, rồi quay lại thêm card.</p>
      )}

      {cats.length > 0 && (
        <div>
          <nav aria-label="Menu bản tin" className="bt-nav">
            {(() => {
              const all = [{ key: "", label: "Tất cả", n: totalCards }, ...cats.filter((c) => !isBoard(c.key) || (c.cardCount ?? 0) > 0).map((c) => ({ key: c.key, label: c.label, n: c.cardCount ?? 0 }))];
              // Menu chưa có card được gom vào "Mục trống" cho đỡ rối (mục đang chọn luôn hiện)
              const main = all.filter((m) => !m.key || m.n > 0 || m.key === filter);
              const empty = all.filter((m) => !main.includes(m));
              return (
                <>
                  <ul className="bt-tabs">
                    {main.map((m) => (
                      <li key={m.key || "all"}>
                        <button type="button" onClick={() => pickCategory(m.key)} aria-current={filter === m.key ? "true" : undefined} className="bt-tab" title={m.label}>
                          <span className="bt-tab-l">{m.label}</span><span className="bt-tab-n">{m.n}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  {empty.length > 0 && (
                    <details className="bt-more" onMouseLeave={(e) => e.currentTarget.removeAttribute("open")}>
                      <summary className="bt-tab">Mục trống<span className="bt-tab-n">{empty.length}</span><Icon n="down" size={14} /></summary>
                      <ul>
                        {empty.map((m) => (
                          <li key={m.key}><button type="button" onClick={(e) => { e.currentTarget.closest("details")?.removeAttribute("open"); pickCategory(m.key); }}>{m.label}</button></li>
                        ))}
                      </ul>
                    </details>
                  )}
                </>
              );
            })()}
            <Link href="/admin/ban-tin/danh-muc" className="bt-manage" title="Quản lý menu"><Icon n="edit" size={14} /> <span>Quản lý menu</span></Link>
          </nav>

          <div className="mt-3 min-w-0">
          {/* ----- Thanh công cụ: tìm kiếm · trạng thái · sắp xếp · kiểu xem ----- */}
          <div className="flex flex-wrap items-center gap-2 border border-ink bg-white p-2">
            <div className="relative min-w-[200px] flex-1 basis-64">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"><Icon n="search" size={16} /></span>
              <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tiêu đề, mô tả, tên tệp…" aria-label="Tìm card" className={`${input} h-9 pl-9`} />
            </div>
            <div className="flex border border-neutral-300 p-0.5" role="group" aria-label="Trạng thái">
              {([["", "Tất cả"], ["active", "Đang hiện"], ["hidden", "Đang ẩn"]] as [Status, string][]).map(([k, l]) => (
                <button key={k || "all"} type="button" aria-pressed={status === k} onClick={() => { setStatus(k); setPage(1); setSelected(new Set()); }}
                  className={`h-8 whitespace-nowrap px-3 text-sm font-semibold transition-colors ${status === k ? "bg-ink text-paper" : "text-neutral-500 hover:text-ink"}`}>
                  {l}{k === "hidden" && stats.hidden > 0 && <span className={`ml-1.5 font-mono text-[11px] ${"text-accent"}`}>{stats.hidden}</span>}
                </button>
              ))}
            </div>
            <select aria-label="Sắp xếp" className={`${input} h-9 w-auto cursor-pointer pr-8`} value={sort} onChange={(e) => { setSort(e.target.value as Sort); setPage(1); }}>
              <option value="order">Theo thứ tự hiển thị</option>
              <option value="old">Thêm trước → thêm sau</option>
              <option value="new">Mới thêm lên đầu</option>
              <option value="title">Tiêu đề A→Z</option>
            </select>
            <div className="flex border border-neutral-300 p-0.5" role="group" aria-label="Kiểu hiển thị">
              {([["table", "list", "Danh sách"], ["grid", "grid", "Lưới"]] as [View, IconName, string][]).map(([k, ic, l]) => (
                <button key={k} type="button" aria-pressed={view === k} title={l} aria-label={l} onClick={() => changeView(k)} className={`inline-flex h-8 w-8 items-center justify-center transition-colors ${view === k ? "bg-ink text-paper" : "text-neutral-500 hover:text-ink"}`}><Icon n={ic} size={16} /></button>
              ))}
            </div>
            <div className="ml-auto flex items-center gap-2">
              <button type="button" className={btnGhost} onClick={() => setImportFiles([])} title="Chọn nhiều ảnh/video/tệp cùng lúc rồi tạo nhiều card"><Icon n="upload" /> Nhập tệp</button>
              <button type="button" className={btnPrimary} onClick={() => openForm(blank())}><Icon n="plus" /> Thêm card</button>
            </div>
          </div>

          {(hasFilter || items.length > 0) && (
            <div className="mt-2 flex min-h-[20px] flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
              {hasFilter && !loading && <span><b className="text-[var(--ink)]">{total}</b> kết quả{filter ? <> trong <b className="text-[var(--ink)]">{catLabel(filter)}</b></> : null}</span>}
              {items.length > 0 && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold"><input type="checkbox" checked={allOnPage} onChange={toggleAll} /> Chọn cả trang ({items.length})</label>
              )}
              {hasFilter && <button type="button" className="font-semibold underline underline-offset-2 hover:text-[var(--ink)]" onClick={clearFilters}>Xóa bộ lọc</button>}
            </div>
          )}

          {/* ----- Danh sách ----- */}
          <div className={`mt-4 transition-opacity ${fetching && !loading ? "opacity-60" : ""}`}>
            {loading && (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3" aria-busy="true">
                {Array.from({ length: 4 }, (_, k) => <li key={k} className="aspect-[4/3] animate-pulse rounded-xl bg-[var(--page)]" />)}
              </ul>
            )}

            {!loading && items.length === 0 && (
              <div className="flex flex-col items-center border-2 border-dashed border-neutral-400 bg-paper px-4 py-16 text-center">
                <Icon n="upload" size={32} />
                <p className="mt-3 font-serif text-xl font-black">{hasFilter ? "Không có card nào khớp" : "Chưa có card nào"}</p>
                <p className="mt-1 max-w-sm text-sm text-[var(--muted)]">{hasFilter ? "Thử đổi từ khóa hoặc bỏ bớt bộ lọc." : "Kéo thả ảnh, PDF, video vào trang này, hoặc tạo từng card."}</p>
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {hasFilter ? (
                    <button type="button" className={btnGhost} onClick={clearFilters}>Xóa bộ lọc</button>
                  ) : (
                    <>
                      <button type="button" className={btnPrimary} onClick={() => openForm(blank())}><Icon n="plus" /> Thêm card đầu tiên</button>
                      <button type="button" className={btnGhost} onClick={() => setImportFiles([])}><Icon n="upload" /> Nhập nhiều tệp</button>
                    </>
                  )}
                </div>
              </div>
            )}

            {/* Dạng danh sách: chia khối theo menu, mỗi card một hàng, nút bấm có chữ */}
            {!loading && items.length > 0 && view === "table" && (() => {
              // Đang xem "Tất cả" theo thứ tự hiển thị thì gom theo menu; còn lại giữ nguyên thứ tự đã sắp xếp
              const grouped = !filter && sort === "order";
              const rows = items.map((c, i) => ({ c, i }));
              const keys = grouped ? Array.from(new Set([...cats.map((x) => x.key), ...items.map((x) => x.categoryKey)])) : [filter];
              const groups = keys
                .map((k) => ({ k, list: grouped ? rows.filter((r) => r.c.categoryKey === k) : rows }))
                .filter((g) => g.list.length > 0);
              return groups.map((g) => (
                <section key={g.k || "all"} className="bl-group">
                  {(grouped || filter) && (
                    <h2 className="bl-head">
                      {grouped ? (
                        <button type="button" className="bl-fold" onClick={() => toggleFold(g.k)} aria-expanded={!folded.has(g.k)}>
                          <span aria-hidden>{folded.has(g.k) ? "▸" : "▾"}</span> {catLabel(g.k)}
                        </button>
                      ) : catLabel(g.k)}
                      {grouped && (
                        <span>
                          {/* Đang tìm/lọc thì không biết tổng của riêng menu → chỉ ghi số đang thấy */}
                          {dq || status ? `${g.list.length} card trên trang này` : `${g.list.length} / ${cats.find((x) => x.key === g.k)?.cardCount ?? g.list.length} card`}
                          <button type="button" className="bl-only" onClick={() => pickCategory(g.k)}>Xem riêng menu này</button>
                        </span>
                      )}
                      {!grouped && <span>{total} card</span>}
                    </h2>
                  )}
                  {isBoard(g.k) && (
                    <p role="alert" className="mb-2 border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                      Đây là bảng thông tin nên card ở đây <b>không hiện trên TV</b>. Hãy chuyển card sang menu khác hoặc xóa. <Link href="/admin/ban-tin/bang-thong-tin" className="font-semibold underline">Sửa nội dung bảng</Link>
                    </p>
                  )}
                  <ul hidden={grouped && folded.has(g.k)}>
                    {g.list.map(({ c, i }) => {
                      const files = mediaOf(c).length ? mediaBadge(c) || TYPE_LABEL[mediaOf(c)[0].type] : "Chưa có tệp";
                      return (
                        <li key={c._id} className={`bl-row ${selected.has(c._id) ? "is-on" : ""} ${c.active ? "" : "is-off"} ${c.priority === "urgent" ? "is-urgent" : ""}`}>
                          <input type="checkbox" className="bl-check" checked={selected.has(c._id)} onChange={(e) => toggleOne(c._id, i, shiftOf(e))} aria-label={`Chọn ${c.title}`} />
                          <span className="bl-num" title="Số thứ tự của card">{c.seq ?? "–"}</span>
                          <button type="button" className="bl-thumb" onClick={() => openForm(fromCard(c))} aria-label={`Sửa ${c.title}`}>
                            <Thumb card={c} className="h-full w-full" />
                          </button>
                          <div className="bl-main">
                            <button type="button" className="bl-title" onClick={() => openForm(fromCard(c))} title={c.title}>{c.title}</button>
                            <p className="bl-meta">
                              {isFresh(c.createdAt) && <b className="bl-new">Mới</b>}
                              <span title={fileLine(c)}>{files}</span>
                              <span>Thêm lúc {addedAt(c.createdAt) || "—"}</span>
                              {!grouped && !filter && <span>{catLabel(c.categoryKey)}</span>}
                              <PrioBadge c={c} />
                            </p>
                          </div>
                          <div className="bl-state">
                            <Switch on={c.active} onChange={() => toggleActive(c)} label={`Hiện/ẩn ${c.title}`} />
                            <span>{c.active ? "Đang hiện" : "Đang ẩn"}</span>
                          </div>
                          <div className="bl-acts">
                            <button type="button" className="bl-btn is-main" onClick={() => openForm(fromCard(c))}><Icon n="edit" size={14} /> Sửa</button>
                            <button type="button" className="bl-btn" onClick={() => duplicate(c)} title="Nhân bản" aria-label={`Nhân bản ${c.title}`}><Icon n="copy" size={14} /></button>
                            <button type="button" className="bl-btn is-del" onClick={() => removeOne(c)} title="Xóa" aria-label={`Xóa ${c.title}`}><Icon n="trash" size={14} /></button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ));
            })()}

            {/* Dạng lưới gọn: ảnh, tiêu đề, một dòng thông tin + công tắc */}
            {!loading && items.length > 0 && view === "grid" && (
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
                {items.map((c, i) => {
                  const badge = mediaBadge(c);
                  const on = selected.has(c._id);
                  const edit = () => openForm(fromCard(c));
                  const bar = c.priority === "urgent" ? "border-t-4 border-t-accent" : c.priority === "notice" ? "border-t-4 border-t-ink" : "";
                  return (
                    <li key={c._id} style={{ animationDelay: `${Math.min(i, 12) * 25}ms` }}
                      className={`bt-card group relative flex flex-col overflow-hidden rounded-xl border bg-white ${bar} ${on ? "border-ink ring-2 ring-ink" : c.active ? "border-neutral-200" : "border-dashed border-neutral-400"}`}>
                      <div className="relative overflow-hidden">
                        <button type="button" onClick={edit} className="block aspect-[16/10] w-full overflow-hidden" aria-label={`Sửa ${c.title}`}>
                          <Thumb card={c} showName className={`bt-zoom h-full w-full ${c.active ? "" : "opacity-40 grayscale"}`} />
                        </button>
                        {!c.active && <span className="pointer-events-none absolute inset-0 m-auto h-fit w-fit bg-ink px-2 py-1 text-xs font-semibold text-paper">Đang ẩn</span>}
                        <label className={`absolute left-1.5 top-1.5 flex h-7 w-7 cursor-pointer items-center justify-center border border-ink bg-paper transition-opacity focus-within:opacity-100 group-hover:opacity-100 ${selected.size > 0 ? "opacity-100" : "sm:opacity-0"}`}>
                          <input type="checkbox" checked={on} onChange={(e) => toggleOne(c._id, i, shiftOf(e))} aria-label={`Chọn ${c.title}`} />
                        </label>
                        <div className="bt-actions absolute right-1.5 top-1.5 flex gap-1">
                          <button type="button" className={ovBtn} onClick={edit} title="Sửa" aria-label={`Sửa ${c.title}`}><Icon n="edit" size={14} /></button>
                          <button type="button" className={ovBtn} onClick={() => duplicate(c)} title="Nhân bản" aria-label={`Nhân bản ${c.title}`}><Icon n="copy" size={14} /></button>
                          <button type="button" className={`${ovBtn} !text-accent hover:!bg-accent hover:!text-white`} onClick={() => removeOne(c)} title="Xóa" aria-label={`Xóa ${c.title}`}><Icon n="trash" size={14} /></button>
                        </div>
                        {badge && <span className="pointer-events-none absolute bottom-1.5 left-1.5 bg-ink/85 px-1.5 py-0.5 text-[11px] font-semibold text-paper">{badge}</span>}
                        {isFresh(c.createdAt) && <span className="pointer-events-none absolute bottom-1.5 right-1.5 bg-accent px-1.5 py-0.5 text-[11px] font-semibold text-white">Mới</span>}
                      </div>
                      <div className="flex flex-1 flex-col gap-1.5 p-2.5">
                        <button type="button" onClick={edit} title={c.title} className="line-clamp-2 text-left text-sm font-semibold leading-snug hover:underline">{c.title}</button>
                        {(c.priority && c.priority !== "normal") || c.expiresAt ? <p><PrioBadge c={c} /></p> : null}
                        <div className="mt-auto flex items-center justify-between gap-2">
                          <p className="min-w-0 truncate text-xs text-[var(--muted)]" title={`${fileLine(c)} · thêm lúc ${addedAt(c.createdAt) || "—"}`}>#{c.seq ?? "–"} · {filter ? addedAt(c.createdAt) || "—" : catLabel(c.categoryKey)}</p>
                          <Switch on={c.active} onChange={() => toggleActive(c)} label={`Hiện/ẩn ${c.title}`} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="mt-3 overflow-hidden rounded-xl border border-neutral-200 bg-white empty:hidden"><Pagination p={pager} /></div>
          </div>
          </div>
        </div>
      )}

      {/* ----- Thanh thao tác hàng loạt (hiện khi có card được chọn) ----- */}
      {selected.size > 0 && (
        <div className="bt-up fixed inset-x-0 bottom-0 z-30 border-t-4 border-accent bg-ink text-paper">
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-6">
            <span className="mr-2 text-sm font-bold">Đã chọn {selected.size} card</span>
            <button type="button" className={bulkBtn} onClick={() => bulk("show")}><Icon n="eye" size={14} /> Hiện</button>
            <button type="button" className={bulkBtn} onClick={() => bulk("hide")}><Icon n="eyeOff" size={14} /> Ẩn</button>
            <select aria-label="Chuyển tới menu" className="h-8 border border-paper/50 bg-ink px-2 text-xs text-paper" value={bulkTarget} onChange={(e) => setBulkTarget(e.target.value)}>
              <option value="">Chuyển tới menu…</option>
              {cardCats.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
            <button type="button" className={bulkBtn} disabled={!bulkTarget} onClick={() => bulk("move")}>Chuyển</button>
            <button type="button" className={`${bulkBtn} !border-accent !text-[#ff6b6b] hover:!bg-accent hover:!text-white`} onClick={() => bulk("delete")}><Icon n="trash" size={14} /> Xóa</button>
            <button type="button" className="ml-auto text-xs font-semibold underline" onClick={() => setSelected(new Set())}>Bỏ chọn</button>
          </div>
        </div>
      )}

      {/* ----- Lớp phủ khi kéo tệp vào trang ----- */}
      {dragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-paper/90 p-6">
          <div className="border-2 border-dashed border-ink bg-paper px-10 py-12 text-center">
            <p className="font-serif text-2xl font-black">Thả tệp vào đây</p>
            <p className="mt-1 text-sm text-[var(--muted)]">Ảnh, PDF, Word, Excel — chọn cách tạo card ở bước sau.</p>
          </div>
        </div>
      )}

      {/* ----- Khung sửa / thêm card ----- */}
      {form && (
        <Drawer title={form.id ? "Sửa card" : "Card mới"} size="max-w-3xl" onClose={closeForm}
          headerExtra={form.id && items.length > 1 && editIdx >= 0 ? (
            <div className="flex items-center gap-1" title="Chuyển sang card trước / sau trong trang này">
              <button type="button" className={iconBtn} disabled={editIdx <= 0} onClick={() => goCard(-1)} aria-label="Card trước"><Icon n="left" /></button>
              <span className="min-w-[3.5rem] text-center font-mono text-xs text-[var(--muted)]">{editIdx + 1} / {items.length}</span>
              <button type="button" className={iconBtn} disabled={editIdx >= items.length - 1} onClick={() => goCard(1)} aria-label="Card sau"><Icon n="right" /></button>
            </div>
          ) : null}
          footer={<>
            <button type="button" className={btnPrimary} disabled={saving || uploading} onClick={() => save()}>{saving ? <><Spinner /> Đang lưu…</> : uploading ? "Đang tải tệp…" : form.id ? "Lưu thay đổi" : "Lưu card"}</button>
            {!form.id && <button type="button" className={btnGhost} disabled={saving || uploading} onClick={() => save(true)} title="Lưu rồi mở ngay card trống tiếp theo, giữ nguyên danh mục">Lưu & thêm tiếp</button>}
            <button type="button" className={btnGhost} onClick={closeForm}>Hủy</button>
            <span className="ml-auto text-xs text-[var(--muted)]">{dirty ? <b className="text-red-700">● Chưa lưu</b> : "Ctrl+S để lưu"}</span>
          </>}>
          <DropArea onFiles={addAttachments} disabled={uploading} overlay="Thả để thêm vào card" className="space-y-6">
            {(openPicker) => {
              const atts = form.attachments;
              const pdfCount = atts.filter((a) => a.type === "pdf").length;
              const imgCount = atts.filter((a) => a.type === "image").length;
              const showTiming = imgCount + pdfCount > 1 || pdfCount > 0;
              const secs = Math.min(120, Math.max(2, Number(form.slideSeconds) || 8));
              const setSecs = (n: number) => setForm((f) => (f ? { ...f, slideSeconds: String(Math.min(120, Math.max(2, Math.round(n) || 8))) } : f));
              const coverIdx = atts.findIndex((a) => a.type === "image");
              const fileName = (a: Att) => a.name || decodeURIComponent(a.url.split("/").pop() || "tệp");
              const stepCls = "h-9 w-9 text-base leading-none transition-colors hover:bg-[var(--page)] disabled:cursor-not-allowed disabled:opacity-30";
              return (
                <>
                  {/* ----- Thông tin chính ----- */}
                  <section className="space-y-3">
                    <div>
                      <label className="sr-only" htmlFor="cd-title">Tiêu đề</label>
                      <input id="cd-title" ref={titleRef} className={`${input} h-12 text-lg font-semibold`} value={form.title} maxLength={300} autoFocus placeholder="Tiêu đề card — VD: Hội nghị tổng kết công tác năm 2026"
                        onChange={(e) => setForm({ ...form, title: e.target.value })} />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--muted)]" htmlFor="cd-cat">Danh mục</label>
                        <select id="cd-cat" className={`${input} mt-1 h-10`} value={form.categoryKey} onChange={(e) => setForm({ ...form, categoryKey: e.target.value })}>
                          {isBoard(form.categoryKey) && <option value={form.categoryKey} disabled>{catLabel(form.categoryKey)} (bảng thông tin, hãy chọn menu khác)</option>}
                          {cardCats.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                        </select>
                      </div>
                      <button type="button" role="switch" aria-checked={form.active} onClick={() => setForm({ ...form, active: !form.active })}
                        title={form.active ? "Công chúng đang thấy card này — bấm để ẩn (lưu nháp)" : "Chỉ quản trị viên thấy — bấm để hiện lên trang Bản tin"}
                        className={`inline-flex h-10 items-center justify-center gap-2 border px-4 text-sm font-semibold transition-colors ${form.active ? "border-ink bg-ink text-paper" : "border-neutral-300 bg-[var(--page)] text-[var(--muted)] hover:text-ink"}`}>
                        <Icon n={form.active ? "eye" : "eyeOff"} size={16} />{form.active ? "Đang hiện" : "Đang ẩn (nháp)"}
                      </button>
                    </div>
                  </section>

                  {/* ----- Mức độ thông báo ----- */}
                  <section>
                    <p id="cd-prio-l" className="block text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Mức độ thông báo <Help>Bình thường: card thường. Lưu ý: khung viền kép. Khẩn: khung đỏ và dải đầu trang.</Help></p>
                    <div role="radiogroup" aria-labelledby="cd-prio-l" className="mt-1.5 grid grid-cols-3 border border-neutral-300 bg-white p-1">
                      {LEVELS.map((l) => {
                        const on = form.priority === l.v;
                        const tone = l.v === "urgent" ? "bg-accent text-white" : "bg-ink text-paper";
                        return (
                          <button key={l.v} type="button" role="radio" aria-checked={on} onClick={() => setForm({ ...form, priority: l.v, expiresAt: l.v === "normal" ? "" : form.expiresAt })}
                            className={`h-9 text-sm font-semibold transition-colors duration-200 ${on ? tone : "hover:bg-[var(--page)]"}`}>
                            {l.label}
                          </button>
                        );
                      })}
                    </div>
                                        {form.priority !== "normal" && (
                      <div className="mt-3 grid gap-3 sm:grid-cols-[auto_1fr] sm:items-end">
                        <div>
                          <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--muted)]" htmlFor="cd-exp">Hiện đến hết ngày</label>
                          <input id="cd-exp" type="date" min={vnDate(Date.now())} className={`${input} mt-1 h-10`} value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} />
                        </div>
                        <p className="sm:mb-2.5"><Help>Để trống nếu không có hạn. Qua ngày này card tự ẩn.{form.priority === "urgent" ? " Thông báo khẩn hiện trên dải đỏ đầu trang và đứng đầu danh mục." : " Card lưu ý đứng sau các thông báo khẩn."}</Help></p>
                      </div>
                    )}
                  </section>

                  {/* ----- Ảnh & tệp ----- */}
                  <section>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold">Hình ảnh & tệp {atts.length > 0 && <span className="font-mono text-xs font-normal text-[var(--muted)]">({atts.length}/{MAX_FILES})</span>} <Help>Kéo thả hoặc dán ảnh bằng Ctrl+V. Ảnh đầu tiên là ảnh bìa, kéo ảnh để đổi thứ tự. Video MP4 tối đa 150MB; ảnh, PDF, Word, Excel tối đa 15MB mỗi tệp.</Help></h3>
                      {atts.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {atts.length > 1 && <button type="button" className={btnSm} onClick={() => setForm((f) => (f ? { ...f, attachments: [...f.attachments].sort((a, b) => naturalName(a.name || a.url, b.name || b.url)) } : f))} title="Xếp lại theo tên tệp (1, 2, 10…)">Xếp theo tên</button>}
                          {atts.length > 1 && <button type="button" className={`${btnSm} text-red-700`} onClick={async () => { if (await confirm({ title: "Gỡ hết ảnh/tệp khỏi card?", message: "Tệp vẫn còn trên máy chủ, chỉ gỡ khỏi card này. Bấm Lưu mới áp dụng.", tone: "danger", confirmText: "Gỡ hết" })) setForm((f) => (f ? { ...f, attachments: [] } : f)); }}>Gỡ hết</button>}
                          {atts.length + pending.length < MAX_FILES && <button type="button" className={btnSm} onClick={openPicker} disabled={uploading}><Icon n="plus" size={14} />Thêm</button>}
                        </div>
                      )}
                    </div>

                    {atts.length === 0 && !uploading && (
                      <button type="button" onClick={openPicker} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-neutral-300 bg-white px-4 py-5 text-center transition-colors hover:border-ink hover:bg-[var(--page)]">
                        <Icon n="upload" size={18} />
                        <span className="text-sm font-semibold">Kéo thả ảnh / PDF vào đây, hoặc bấm để chọn</span>
                                              </button>
                    )}

                    {(atts.length > 0 || uploading) && (
                      <>
                                                <ol className="mt-2 space-y-2">
                          {atts.map((a, i) => (
                            <li key={`${a.url}-${i}`}
                              onDragOver={(e) => { if (dragIdx !== null) { e.preventDefault(); setOverIdx(i); } }}
                              onDrop={(e) => { if (dragIdx === null) return; e.preventDefault(); e.stopPropagation(); reorderAtt(dragIdx, i); setDragIdx(null); setOverIdx(null); }}
                              className={`bt-row flex gap-2.5 rounded-xl border bg-paper p-2 transition-[opacity,box-shadow] ${overIdx === i && dragIdx !== null && dragIdx !== i ? "border-ink ring-2 ring-ink" : "border-neutral-300"} ${dragIdx === i ? "opacity-40" : ""}`}>
                              <div draggable onDragStart={(e) => { setDragIdx(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); }} onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}
                                className="group relative aspect-[4/3] w-24 shrink-0 cursor-grab self-start overflow-hidden border border-neutral-300 bg-white active:cursor-grabbing" title="Kéo để đổi thứ tự">
                                {a.type === "image" ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={mediaUrl(a.url)} alt="" draggable={false} className="h-full w-full object-contain" />
                                ) : a.type === "video" ? (
                                  <>
                                    <video src={`${mediaUrl(a.url)}#t=0.1`} muted playsInline preload="metadata" draggable={false} className="pointer-events-none h-full w-full bg-black object-contain" />
                                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-2xl text-white/90 drop-shadow">▶</span>
                                  </>
                                ) : (
                                  <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-ink p-2 text-center text-paper">
                                    <span className="font-mono text-lg font-bold">{TYPE_LABEL[a.type]}</span>
                                  </div>
                                )}
                                <span className="absolute left-1 top-1 flex h-5 min-w-5 items-center justify-center bg-ink px-1 font-mono text-[11px] font-bold text-paper">{i + 1}</span>
                                {i === coverIdx && <span className="absolute bottom-1 left-1 inline-flex items-center gap-1 bg-accent px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-white"><Icon n="star" size={10} />Bìa</span>}
                                <span className="absolute bottom-1 right-1 bg-paper/90 p-0.5 text-ink opacity-0 transition-opacity group-hover:opacity-100"><Icon n="grip" size={14} /></span>
                              </div>
                              <div className="flex min-w-0 flex-1 flex-col gap-1">
                                <p className="flex items-center gap-2 truncate font-mono text-[11px] text-[var(--muted)]" title={fileName(a)}>
                                  <span className="shrink-0 border border-neutral-400 px-1 font-bold">{TYPE_LABEL[a.type]}</span>
                                  <span className="truncate">{fileName(a)}</span>
                                </p>
                                <textarea rows={2} maxLength={1000} className={`${input} resize-none py-1.5 text-xs`} value={a.caption || ""} placeholder={`Mô tả ${a.type === "image" ? "ảnh" : a.type === "video" ? "video" : "tệp"} ${i + 1} (hiện dưới ảnh trên màn hình)…`} onChange={(e) => setAttCaption(i, e.target.value)} aria-label={`Mô tả ${i + 1}`} />
                                {a.type === "doc" && <p className="text-[11px] text-[var(--muted)]">Word/Excel không xem trước được: chỉ có nút tải trong cửa sổ xem to, không chạy trong ô card.</p>}
                              </div>
                              <div className="grid shrink-0 grid-cols-2 content-start gap-1">
                                <button type="button" className={`${iconBtn} h-7 w-7`} disabled={i === 0} onClick={() => reorderAtt(i, i - 1)} aria-label="Dời lên" title="Dời lên"><Icon n="up" size={14} /></button>
                                <button type="button" className={`${iconBtn} h-7 w-7`} disabled={i === atts.length - 1} onClick={() => reorderAtt(i, i + 1)} aria-label="Dời xuống" title="Dời xuống"><Icon n="down" size={14} /></button>
                                {a.type === "image" && i !== coverIdx ? <button type="button" className={`${iconBtn} h-7 w-7`} onClick={() => reorderAtt(i, 0)} aria-label="Đặt làm ảnh bìa" title="Đặt làm ảnh bìa"><Icon n="star" size={14} /></button> : <span className="h-7 w-7" />}
                                <button type="button" className={`${iconBtn} h-7 w-7 text-red-700`} onClick={() => removeAtt(i)} aria-label="Gỡ khỏi card" title="Gỡ khỏi card"><Icon n="x" size={14} /></button>
                              </div>
                            </li>
                          ))}
                          {pending.map((p) => (
                            <li key={p.id} className="flex items-center gap-3 border border-dashed border-neutral-400 bg-[var(--page)] p-3 text-xs text-[var(--muted)]">
                              <Spinner />
                              <div className="min-w-0 flex-1">
                                <p className="truncate text-[var(--ink)]">{p.name}</p>
                                <div className="mt-1.5 h-1 bg-neutral-300"><div className="h-full bg-ink transition-[width] duration-200" style={{ width: `${p.pct ?? 0}%` }} /></div>
                              </div>
                              <span className="shrink-0 font-mono text-[11px]">{p.pct === 100 ? "Đang lưu…" : typeof p.pct === "number" ? `${p.pct}%` : ""}</span>
                            </li>
                          ))}
                        </ol>
                        {atts.length + pending.length < MAX_FILES && (
                          <button type="button" onClick={openPicker} disabled={uploading} className="mt-2 flex h-11 w-full items-center justify-center gap-2 border-2 border-dashed border-neutral-400 text-sm font-semibold transition-colors hover:border-ink hover:bg-[var(--page)] disabled:opacity-40">
                            <Icon n="plus" size={16} /> Thêm ảnh / tệp
                          </button>
                        )}
                      </>
                    )}

                    {/* Thời gian chuyển ảnh: chỉ hiện khi card có nhiều hơn 1 mục chạy được */}
                    {showTiming && (
                      <div className="mt-3 border border-neutral-300 bg-[var(--page)] p-3">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                          <span className="text-sm font-semibold">Mỗi ảnh hiện <Help>Với PDF, mỗi trang (tối đa 8 trang đầu) cũng hiện trong khoảng thời gian này.</Help></span>
                          <div className="flex items-stretch border border-neutral-300 bg-paper">
                            <button type="button" className={stepCls} onClick={() => setSecs(secs - 1)} disabled={secs <= 2} aria-label="Giảm 1 giây">−</button>
                            <input id="cd-secs" type="number" inputMode="numeric" min={2} max={120} aria-label="Số giây mỗi ảnh" className="w-14 border-x border-neutral-300 bg-paper text-center font-mono text-sm font-semibold focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                              value={form.slideSeconds} onChange={(e) => setForm({ ...form, slideSeconds: e.target.value })} onBlur={() => setSecs(Number(form.slideSeconds))} />
                            <button type="button" className={stepCls} onClick={() => setSecs(secs + 1)} disabled={secs >= 120} aria-label="Tăng 1 giây">+</button>
                          </div>
                          <span className="text-sm">giây</span>
                          <div className="flex flex-wrap gap-1" role="group" aria-label="Chọn nhanh">
                            {[5, 8, 10, 15, 20, 30].map((n) => (
                              <button key={n} type="button" onClick={() => setSecs(n)} aria-pressed={secs === n} className={`h-8 min-w-10 border px-2 font-mono text-xs font-semibold transition-colors ${secs === n ? "border-ink bg-ink text-paper" : "border-neutral-300 bg-paper hover:bg-[var(--page)]"}`}>{n}s</button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </section>

                  {atts.length === 0 && (
                    <div>
                      <label className={labelCls} htmlFor="cd-cap">Mô tả <span className="font-normal text-[var(--muted)]">(không bắt buộc)</span></label>
                      <textarea id="cd-cap" rows={3} className={`${input} mt-1 py-2`} value={form.caption} onChange={(e) => setForm({ ...form, caption: e.target.value })} />
                                          </div>
                  )}

                  {/* ----- Tùy chọn ít dùng: thu gọn mặc định ----- */}
                  <details key={form.id ?? "new"} className="group border-t border-neutral-300 pt-3" open={!!form.linkUrl || form.order !== ""}>
                    <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
                      <span>Tùy chọn khác <span className="font-normal text-[var(--muted)]">· thứ tự, link bài gốc</span></span>
                      <span className="text-[var(--muted)] transition-transform group-open:rotate-180"><Icon n="down" size={16} /></span>
                    </summary>
                    <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_110px]">
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--muted)]" htmlFor="cd-link">Link bài gốc</label>
                        <input id="cd-link" className={`${input} mt-1 h-10`} value={form.linkUrl} placeholder="https://…" onChange={(e) => setForm({ ...form, linkUrl: e.target.value })} />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--muted)]" htmlFor="cd-order">Thứ tự</label>
                        <input id="cd-order" type="number" className={`${input} mt-1 h-10`} value={form.order} placeholder="Cuối" onChange={(e) => setForm({ ...form, order: e.target.value })} />
                      </div>
                    </div>
                  </details>
                </>
              );
            }}
          </DropArea>
        </Drawer>
      )}

      {/* ----- Hộp nhập hàng loạt ----- */}
      {importFiles !== null && (
        <ImportDrawer cats={cardCats} defaultCat={defaultCat(filter)} initialFiles={importFiles} upload={upload} create={(b) => call("POST", b, "Không tạo được card.")} onClose={() => setImportFiles(null)} onDone={reload} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Nhập hàng loạt                                                      */
/* ------------------------------------------------------------------ */
function ImportDrawer({ cats, defaultCat, initialFiles, upload, create, onClose, onDone }: {
  cats: Cat[]; defaultCat: string; initialFiles: File[]; upload: (f: File, onProgress?: (pct: number) => void) => Promise<Att>; create: (b: Record<string, unknown>) => Promise<unknown>; onClose: () => void; onDone: () => Promise<unknown>;
}) {
  const previews = useRef<string[]>([]);
  const makeItems = (fs: File[]): Item[] => fs.map((f) => {
    const preview = f.type.startsWith("image/") ? URL.createObjectURL(f) : "";
    if (preview) previews.current.push(preview);
    return { id: uid(), file: f, title: titleFromFile(f.name), preview };
  });

  const [cat, setCat] = useState(defaultCat);
  const [mode, setMode] = useState<"each" | "merge">("each");
  const [title, setTitle] = useState("");
  const [list, setList] = useState<Item[]>(() => makeItems(initialFiles).sort((a, b) => naturalName(a.file.name, b.file.name)));
  const [jobs, setJobs] = useState<Record<string, Job>>({});
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);

  const close = () => { previews.current.forEach((u) => URL.revokeObjectURL(u)); onClose(); };
  const resetRun = () => { setFinished(false); setJobs({}); };
  const addFiles = (fs: File[]) => { setList((p) => [...p, ...makeItems(fs)].sort((a, b) => naturalName(a.file.name, b.file.name))); resetRun(); };
  const removeItem = (id: string) => setList((p) => p.filter((x) => x.id !== id));
  const setItemTitle = (id: string, t: string) => setList((p) => p.map((x) => (x.id === id ? { ...x, title: t } : x)));
  const moveItem = (i: number, d: -1 | 1) => setList((p) => {
    const j = i + d;
    if (j < 0 || j >= p.length) return p;
    const a = [...p];
    [a[i], a[j]] = [a[j], a[i]];
    return a;
  });

  const run = async () => {
    if (!cat || !list.length || running) return;
    const snap = list;
    const setJob = (id: string, j: Partial<Job>) => setJobs((p) => ({ ...p, [id]: { ...p[id], ...j } }));
    setRunning(true);
    setFinished(false);
    setJobs(Object.fromEntries(snap.map((it) => [it.id, { name: it.file.name, state: "wait" } as Job])));
    // 1) Tải tệp lên (3 tệp song song)  2) Tạo card lần lượt để thứ tự không bị lẫn
    const ups = await pool(snap, 3, async (it) => {
      setJob(it.id, { state: "run" });
      try { return await upload(it.file, (pct) => setJob(it.id, { pct })); } catch (e) { setJob(it.id, { state: "err", msg: (e as Error).message }); return null; }
    });
    let ok = 0;
    if (mode === "merge") {
      const pairs = snap.map((it, i) => ({ it, a: ups[i] })).filter((x): x is { it: Item; a: Att } => !!x.a);
      if (pairs.length) {
        try {
          await create({ categoryKey: cat, title: title.trim() || snap[0].title || "Chưa đặt tiêu đề", attachments: pairs.map((x) => x.a) });
          ok = pairs.length;
          pairs.forEach((x) => setJob(x.it.id, { state: "ok" }));
        } catch (e) { pairs.forEach((x) => setJob(x.it.id, { state: "err", msg: (e as Error).message })); }
      }
    } else {
      for (let i = 0; i < snap.length; i++) {
        const a = ups[i];
        if (!a) continue;
        try {
          await create({ categoryKey: cat, title: snap[i].title.trim() || "Chưa đặt tiêu đề", attachments: [a] });
          setJob(snap[i].id, { state: "ok" });
          ok++;
        } catch (e) { setJob(snap[i].id, { state: "err", msg: (e as Error).message }); }
      }
    }
    setRunning(false);
    setFinished(true);
    if (ok) await onDone();
  };

  const states = Object.values(jobs);
  const okN = states.filter((j) => j.state === "ok").length;
  const errN = states.filter((j) => j.state === "err").length;
  const firstErr = states.find((j) => j.state === "err")?.msg;

  return (
    <Drawer title="Nhập nhiều tệp" onClose={() => !running && close()}
      footer={<>
        {!finished && <button type="button" className={btnPrimary} disabled={running || !list.length || !cat} onClick={run}>{running ? <><Spinner /> Đang nhập…</> : !list.length ? "Chưa có tệp" : mode === "each" ? `Tạo ${list.length} card` : `Tạo 1 card từ ${list.length} tệp`}</button>}
        {finished && errN > 0 && <button type="button" className={btnGhost} onClick={() => { setList((p) => p.filter((x) => jobs[x.id]?.state === "err")); resetRun(); }}>Thử lại {errN} tệp lỗi</button>}
        <button type="button" className={btnGhost} disabled={running} onClick={close}>{finished ? "Xong" : "Hủy"}</button>
        {finished && <span className="ml-auto text-sm font-semibold">{okN} thành công{errN ? ` · ${errN} lỗi` : ""}</span>}
      </>}>
      <DropArea onFiles={addFiles} disabled={running} overlay="Thả để thêm tệp" className="space-y-5">
        {(openPicker) => (
          <>
            <div>
              <label className={labelCls} htmlFor="im-cat">Gán vào danh mục</label>
              <select id="im-cat" className={`${input} mt-1 h-10`} value={cat} disabled={running} onChange={(e) => setCat(e.target.value)}>
                {cats.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </div>

            <fieldset>
              <legend className={labelCls}>Cách tạo card</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {([["each", "Mỗi tệp = 1 card", "Tiêu đề lấy từ tên tệp, sửa ngay trong danh sách bên dưới."], ["merge", "Gộp tất cả vào 1 card", "Các tệp thành ảnh/tệp của một card, theo thứ tự trong danh sách."]] as ["each" | "merge", string, string][]).map(([k, t, d]) => (
                  <label key={k} className={`cursor-pointer border p-3 ${mode === k ? "border-ink bg-[var(--page)]" : "border-neutral-400"}`}>
                    <input type="radio" name="im-mode" className="mr-2" checked={mode === k} disabled={running} onChange={() => { setMode(k); resetRun(); }} />
                    <span className="text-sm font-semibold">{t}</span>
                    <span className="mt-0.5 block pl-5 text-xs text-[var(--muted)]">{d}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {mode === "merge" && (
              <div>
                <label className={labelCls} htmlFor="im-title">Tiêu đề card</label>
                <input id="im-title" className={`${input} mt-1 h-10`} value={title} maxLength={300} disabled={running} placeholder={list[0]?.title || ""} onChange={(e) => setTitle(e.target.value)} />
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <p className={labelCls}>Danh sách tệp {list.length > 0 && <span className="font-mono text-xs font-normal text-[var(--muted)]">({list.length})</span>}</p>
                <div className="flex items-center gap-3">
                  {!running && list.length > 0 && <button type="button" className="text-xs font-semibold underline" onClick={() => { list.forEach((x) => x.preview && URL.revokeObjectURL(x.preview)); setList([]); resetRun(); }}>Xóa danh sách</button>}
                  <button type="button" className={btnSm} disabled={running} onClick={openPicker}><Icon n="plus" size={14} /> Thêm tệp</button>
                </div>
              </div>

              {list.length === 0 ? (
                <button type="button" onClick={openPicker} className="flex w-full flex-col items-center gap-1.5 border-2 border-dashed border-neutral-400 bg-paper px-4 py-10 text-center transition-colors hover:border-ink hover:bg-[var(--page)]">
                  <Icon n="upload" size={26} />
                  <span className="text-sm font-semibold">Kéo thả nhiều ảnh / PDF vào đây, hoặc bấm để chọn</span>
                  <span className="text-xs text-[var(--muted)]">Ảnh, PDF, Word, Excel (tối đa 15MB/tệp) · video MP4 (tối đa 150MB) · tự xếp theo tên</span>
                </button>
              ) : (
                <ul className="max-h-[26rem] divide-y divide-neutral-300 overflow-y-auto border border-neutral-300 bg-paper text-sm">
                  {list.map((it, i) => {
                    const j = jobs[it.id];
                    return (
                      <li key={it.id} className="flex items-center gap-2 p-2">
                        {it.preview ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={it.preview} alt="" className="h-11 w-14 shrink-0 border border-neutral-300 object-cover" />
                        ) : (
                          <span className="flex h-11 w-14 shrink-0 items-center justify-center bg-ink font-mono text-[10px] font-bold text-paper">{(it.file.name.split(".").pop() || "TỆP").slice(0, 4).toUpperCase()}</span>
                        )}
                        <div className="min-w-0 flex-1">
                          {mode === "each" ? (
                            <input className={`${input} h-8 text-sm`} value={it.title} disabled={running} maxLength={300} onChange={(e) => setItemTitle(it.id, e.target.value)} aria-label={`Tiêu đề cho ${it.file.name}`} />
                          ) : (
                            <p className="truncate font-medium" title={it.file.name}>{it.file.name}</p>
                          )}
                          <p className="truncate font-mono text-[11px] text-[var(--muted)]" title={it.file.name}>{mode === "each" ? `${it.file.name} · ` : ""}{fmtSize(it.file.size)}</p>
                        </div>
                        {j && (
                          <span className={`shrink-0 text-xs font-semibold ${j.state === "err" ? "text-red-700" : ""}`} title={j.msg}>
                            {j.state === "run" ? <span className="inline-flex items-center gap-1.5"><Spinner /><span className="font-mono text-[11px]">{j.pct === 100 ? "Đang lưu…" : typeof j.pct === "number" ? `${j.pct}%` : ""}</span></span> : { wait: "Chờ", ok: "✓ Xong", err: "✕ Lỗi", run: "" }[j.state]}
                          </span>
                        )}
                        {!running && !j && (
                          <div className="flex shrink-0 gap-1">
                            {mode === "merge" && <>
                              <button type="button" className={`${iconBtn} h-7 w-7`} disabled={i === 0} onClick={() => moveItem(i, -1)} aria-label="Lên" title="Lên"><Icon n="up" size={14} /></button>
                              <button type="button" className={`${iconBtn} h-7 w-7`} disabled={i === list.length - 1} onClick={() => moveItem(i, 1)} aria-label="Xuống" title="Xuống"><Icon n="down" size={14} /></button>
                            </>}
                            <button type="button" className={`${iconBtn} h-7 w-7 text-red-700`} onClick={() => { if (it.preview) URL.revokeObjectURL(it.preview); removeItem(it.id); }} aria-label="Bỏ tệp" title="Bỏ tệp"><Icon n="x" size={14} /></button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
              {firstErr && <p className="mt-2 text-xs text-red-700">{firstErr}</p>}
            </div>
          </>
        )}
      </DropArea>
    </Drawer>
  );
}

export default function BulletinCardsPage() {
  // useSearchParams cần Suspense khi build production
  return (
    <Suspense fallback={null}>
      <CardsInner />
    </Suspense>
  );
}