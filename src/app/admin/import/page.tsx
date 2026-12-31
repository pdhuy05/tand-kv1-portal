"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAdminKey } from "../AdminShell";
import { useDialog } from "../AdminDialog";

/* ============================================================
 *  Nhập lịch xét xử từ Excel
 *  Trái : luồng 3 bước  ① Chọn file → ② Đọc thử, kiểm tra → ③ Chọn cách nhập và nhập
 *  Phải : dữ liệu đang có trong hệ thống (theo tháng) + lịch sử các lần nhập
 * ============================================================ */

type Preview = {
  filename: string;
  newCategories?: { code: string; count: number }[];
  stats: {
    validRows: number; errorRows: number; warningCount: number;
    dateFrom: string | null; dateTo: string | null; dayCount: number;
    wouldInsert: number; wouldUpdate: number; existingInSameDays: number;
  };
  errors: { row: number; messages: string[] }[];
  warnings: { row?: number; message: string }[];
  sample: { _id?: string; dateKey: string; time: string; roomLabel: string; title: string; caseNumber: string }[];
};

type Batch = {
  _id: string;
  filename: string;
  mode: "upsert" | "replace";
  totalRows: number;
  inserted: number;
  updated: number;
  deleted: number;
  errorRows: number;
  dateFrom: string | null;
  dateTo: string | null;
  createdAt: string;
  liveCount?: number; // số lịch hiện còn thuộc lần nhập này
};

type MonthStat = { month: string; count: number; days: number }; // month = "YYYY-MM"
type Mode = "upsert" | "replace";

/* ---------- Biểu tượng ---------- */
type Ip = React.SVGProps<SVGSVGElement>;
const Svg = ({ children, sw = 1.8, ...p }: Ip & { sw?: number }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={sw} aria-hidden {...p}>{children}</svg>
);
const IconUpload = (p: Ip) => <Svg {...p}><path d="M10 13V3M6 6.5 10 2.5l4 4" strokeLinecap="round" strokeLinejoin="round" /><path d="M3.5 13v2.5A2 2 0 0 0 5.5 17.5h9a2 2 0 0 0 2-2V13" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const IconFile = (p: Ip) => <Svg {...p}><path d="M6 2.5h5.5L15.5 6.5V16a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z" strokeLinejoin="round" /><path d="M11.5 2.5V6a.5.5 0 0 0 .5.5h3.5M7 10.2 11 14M11 10.2 7 14" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const IconRefresh = (p: Ip) => <Svg {...p}><path d="M16.5 10a6.5 6.5 0 0 1-11.13 4.55M3.5 10a6.5 6.5 0 0 1 11.13-4.55" strokeLinecap="round" /><path d="M16.5 3.5V7H13M3.5 16.5V13H7" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const IconCheck = (p: Ip) => <Svg sw={2} {...p}><path d="m4.5 10.5 3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const IconAlert = (p: Ip) => <Svg {...p}><circle cx="10" cy="10" r="7.5" /><path d="M10 6.5V11" strokeLinecap="round" /><circle cx="10" cy="13.6" r="0.9" fill="currentColor" stroke="none" /></Svg>;
const IconTrash = (p: Ip) => <Svg {...p}><path d="M3.5 5.5h13M8 5.5V3.5h4v2M5.5 5.5l.7 10.2a1.5 1.5 0 0 0 1.5 1.3h4.6a1.5 1.5 0 0 0 1.5-1.3l.7-10.2M8.5 9v5M11.5 9v5" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const IconChevron = (p: Ip) => <Svg sw={2} {...p}><path d="M7 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const IconLock = (p: Ip) => <Svg {...p}><rect x="4.5" y="9" width="11" height="7.5" rx="1" /><path d="M7 9V6.5a3 3 0 0 1 6 0V9" strokeLinecap="round" /></Svg>;
const IconDb = (p: Ip) => <Svg {...p}><ellipse cx="10" cy="5" rx="6" ry="2.5" /><path d="M4 5v10c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5V5M4 10c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5" /></Svg>;
function IconSpinner(p: Ip) {
  return (
    <svg viewBox="0 0 20 20" fill="none" {...p}>
      <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M17.5 10a7.5 7.5 0 0 0-7.5-7.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/* ---------- Kiểu dùng chung ---------- */
const btnPrimary =
  "inline-flex min-h-[44px] items-center justify-center gap-2 bg-[var(--brand)] px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-dark)] disabled:cursor-not-allowed disabled:opacity-40";
const btnGhost =
  "inline-flex min-h-[40px] items-center justify-center gap-2 border border-[var(--line)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--page)] disabled:cursor-not-allowed disabled:opacity-40";
const kicker = "font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[var(--muted)]";

const MAX_BYTES = 10 * 1024 * 1024;
const fmtSize = (n: number) => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const fmtMonth = (m: string) => `${m.slice(5)}/${m.slice(0, 4)}`;
const fmtNum = (n: number) => n.toLocaleString("vi-VN");
const vnDateTime = (iso: string) => new Date(iso).toLocaleString("vi-VN");
const vnDate = (key: string | null) => (key ? key.split("-").reverse().join("/") : "—");

/* ---------- Khung một bước ---------- */
type StepState = "active" | "done" | "locked";
function Step({ n, title, state, aside, children }: { n: number; title: string; state: StepState; aside?: React.ReactNode; children?: React.ReactNode }) {
  const locked = state === "locked";
  return (
    <section
      aria-label={`Bước ${n}: ${title}`}
      className={`border bg-paper ${state === "active" ? "border-ink border-t-4 shadow-[4px_4px_0_0_#111]" : "border-[var(--line)] border-t-4 border-t-[var(--line)]"} ${locked ? "opacity-60" : ""}`}
    >
      <header className="flex items-center gap-3 px-4 py-3 sm:px-5">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center border font-mono text-sm font-bold ${
            state === "done" ? "border-ink bg-ink text-paper" : state === "active" ? "border-ink bg-paper text-[var(--ink)]" : "border-[var(--line)] text-[var(--muted)]"
          }`}
        >
          {state === "done" ? <IconCheck className="h-4 w-4" /> : n}
        </span>
        <h2 className="min-w-0 flex-1 font-serif text-lg font-black leading-tight">{title}</h2>
        {locked ? <IconLock className="h-4 w-4 text-[var(--muted)]" /> : aside}
      </header>
      {!locked && children && <div className="border-t border-[var(--line)] px-4 py-4 sm:px-5 sm:py-5">{children}</div>}
    </section>
  );
}

/** Ô số liệu trong kết quả đọc thử */
function Kpi({ label, value, tone }: { label: string; value: number; tone?: "bad" | "good" }) {
  return (
    <div className={`px-4 py-3 ${tone === "bad" && value > 0 ? "bg-red-50" : ""}`}>
      <p className={kicker}>{label}</p>
      <p className={`mt-1 font-serif text-3xl font-black leading-none tabular-nums ${tone === "bad" && value > 0 ? "text-accent" : ""}`}>{fmtNum(value)}</p>
    </div>
  );
}

/** Nhóm cảnh báo/lỗi gập được */
function Issue({ tone, title, count, defaultOpen, children }: { tone: "bad" | "warn" | "info"; title: string; count?: number; defaultOpen?: boolean; children: React.ReactNode }) {
  const cls = tone === "bad" ? "border-red-300 bg-red-50 text-red-900" : tone === "warn" ? "border-amber-300 bg-amber-50 text-amber-900" : "border-[var(--line)] bg-[var(--page)] text-[var(--ink)]";
  return (
    <details open={defaultOpen} className={`group border ${cls}`}>
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3.5 py-2.5 text-sm font-semibold [&::-webkit-details-marker]:hidden">
        <IconAlert className="h-4 w-4 shrink-0" />
        <span className="flex-1">{title}</span>
        {count !== undefined && <span className="font-mono text-xs">{count}</span>}
        <IconChevron className="h-4 w-4 transition-transform group-open:rotate-90" />
      </summary>
      <div className="border-t border-current/20 px-3.5 py-2.5 text-sm">{children}</div>
    </details>
  );
}

/** Thẻ chọn cách nhập */
function ModeCard({ selected, onSelect, title, tag, description, effect }: { selected: boolean; onSelect: () => void; title: string; tag?: string; description: string; effect: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`relative flex flex-col gap-1.5 border p-4 text-left transition-colors ${selected ? "border-ink bg-white ring-1 ring-ink" : "border-[var(--line)] hover:bg-[var(--page)]"}`}
    >
      <span className="flex items-center gap-2">
        <span className={`flex h-4 w-4 shrink-0 items-center justify-center border border-ink ${selected ? "bg-ink" : ""}`}>{selected && <i className="h-1.5 w-1.5 bg-paper" />}</span>
        <span className="text-sm font-bold">{title}</span>
        {tag && <span className="border border-amber-500/50 bg-amber-500/10 px-1.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">{tag}</span>}
      </span>
      <span className="text-xs leading-relaxed text-[var(--muted)]">{description}</span>
      <span className={`mt-1 border-t border-dashed pt-2 text-xs font-semibold ${selected ? "border-ink/40 text-[var(--ink)]" : "border-[var(--line)] text-[var(--muted)]"}`}>{effect}</span>
    </button>
  );
}

/** 1 dòng lịch sử — bấm để mở xem chi tiết; nút thùng rác xóa dữ liệu của lần nhập đó. */
function HistoryRow({ batch, onDelete, deleting }: { batch: Batch; onDelete: (b: Batch) => void; deleting: boolean }) {
  const [open, setOpen] = useState(false);
  const live = batch.liveCount ?? 0;
  return (
    <li className="border-b border-[var(--page)] last:border-b-0">
      <div className="flex items-center gap-1 pr-2">
        <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-2.5 px-4 py-3 text-left hover:bg-[var(--page)]/50">
          <IconChevron className={`h-3.5 w-3.5 shrink-0 text-[var(--muted)] transition-transform ${open ? "rotate-90" : ""}`} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold">{batch.filename}</span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--muted)]">
              {vnDateTime(batch.createdAt)}
              <span className="font-mono">
                <b className="text-green-700">+{batch.inserted}</b> <b>↻{batch.updated}</b>
                {batch.deleted > 0 && <b className="text-accent"> −{batch.deleted}</b>}
                {batch.errorRows > 0 && <b className="text-amber-700"> {batch.errorRows} lỗi</b>}
              </span>
            </span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => onDelete(batch)}
          disabled={deleting}
          aria-label={`Xóa dữ liệu của file ${batch.filename}`}
          title="Xóa dữ liệu của lần nhập này"
          className="flex h-9 w-9 shrink-0 items-center justify-center text-[var(--muted)] transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
        >
          {deleting ? <IconSpinner className="h-4 w-4 animate-spin" /> : <IconTrash className="h-4 w-4" />}
        </button>
      </div>
      {open && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 bg-[var(--page)] px-4 py-3 text-xs">
          {[
            ["Cách nhập", batch.mode === "replace" ? "Thay thế theo ngày" : "Thêm và cập nhật"],
            ["Dòng hợp lệ", fmtNum(batch.totalRows)],
            ["Khoảng ngày", `${vnDate(batch.dateFrom)} – ${vnDate(batch.dateTo)}`],
            ["Còn trong hệ thống", live > 0 ? `${fmtNum(live)} lịch` : "không còn lịch nào"],
          ].map(([k, v]) => (
            <div key={k}>
              <dt className="font-mono text-[10px] uppercase tracking-wider text-[var(--muted)]">{k}</dt>
              <dd className="mt-0.5 font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      )}
    </li>
  );
}

export default function ImportPage() {
  const { key } = useAdminKey();
  const { confirm, toast } = useDialog();
  const [file, setFile] = useState<File | null>(null);
  const [mode, setMode] = useState<Mode>("upsert");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const [history, setHistory] = useState<Batch[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [months, setMonths] = useState<MonthStat[]>([]);
  const [deletingKey, setDeletingKey] = useState<string | null>(null); // id lần nhập hoặc "m:YYYY-MM" đang xóa
  const [tab, setTab] = useState<"months" | "history">("months");

  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState("");

  async function loadHistory() {
    setHistoryLoading(true);
    try {
      const res = await fetch("/api/hearings/imports", { headers: { "x-admin-key": key } });
      const data = await res.json();
      if (res.ok) {
        setHistory(data.items || []);
        setMonths(data.months || []);
      }
    } finally {
      setHistoryLoading(false);
    }
  }

  useEffect(() => {
    if (key) loadHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  async function send(url: string, extra?: Record<string, string>) {
    if (!file) return null;
    const fd = new FormData();
    fd.append("file", file);
    Object.entries(extra || {}).forEach(([k, v]) => fd.append(k, v));
    const res = await fetch(url, { method: "POST", headers: { "x-admin-key": key }, body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Có lỗi xảy ra.");
    return data;
  }

  async function runPreview() {
    setBusy(true); setMessage(null); setPreview(null);
    try {
      setPreview(await send("/api/hearings/import/preview"));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function runCommit() {
    // Thay thế theo ngày sẽ xóa lịch đang có: hỏi lại trước khi làm
    if (mode === "replace" && preview && preview.stats.existingInSameDays > 0) {
      const ok = await confirm({
        title: `Thay thế lịch của ${fmtNum(preview.stats.dayCount)} ngày?`,
        message: `${fmtNum(preview.stats.existingInSameDays)} phiên xét xử đang có trong các ngày này sẽ bị xóa rồi nạp lại ${fmtNum(preview.stats.validRows)} dòng từ file. Không thể khôi phục.`,
        tone: "danger",
        confirmText: "Thay thế",
      });
      if (!ok) return;
    }
    setBusy(true); setMessage(null);
    try {
      const d = await send("/api/hearings/import/commit", { mode });
      setMessage({
        ok: true,
        text: `Đã nhập xong: thêm ${d.inserted}, cập nhật ${d.updated}${d.deleted ? `, xóa ${d.deleted} dòng cũ` : ""}, bỏ qua ${d.skippedErrorRows} dòng lỗi.${d.newCategories?.length ? ` Đã tự thêm ${d.newCategories.length} loại án mới vào mục Loại án: ${d.newCategories.join(", ")}.` : ""}`,
      });
      toast.success("Đã nhập dữ liệu xong.");
      setPreview(null);
      setFile(null);
      loadHistory();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function callDelete(body: Record<string, string>, busyKey: string) {
    setDeletingKey(busyKey);
    try {
      const res = await fetch("/api/hearings/imports", {
        method: "DELETE",
        headers: { "x-admin-key": key, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || "Không xóa được.");
      await loadHistory();
      return (d.deleted as number) ?? 0;
    } catch (e) {
      toast.error((e as Error).message);
      return null;
    } finally {
      setDeletingKey(null);
    }
  }

  async function deleteBatch(b: Batch) {
    const n = b.liveCount ?? 0;
    const ok = await confirm({
      title: n > 0 ? `Xóa ${fmtNum(n)} lịch của file "${b.filename}"?` : `Xóa "${b.filename}" khỏi lịch sử?`,
      message:
        n > 0
          ? "Các lịch xét xử đang thuộc lần nhập này sẽ bị xóa khỏi hệ thống và không thể khôi phục. Lịch của các lần nhập khác không bị ảnh hưởng. Dòng nhật ký của lần nhập cũng bị xóa."
          : "Lần nhập này không còn lịch nào trong hệ thống, nên chỉ xóa dòng ghi nhật ký.",
      tone: "danger",
      confirmText: n > 0 ? `Xóa ${fmtNum(n)} lịch` : "Xóa khỏi lịch sử",
    });
    if (!ok) return;
    const deleted = await callDelete({ batchId: b._id }, b._id);
    if (deleted !== null) toast.success(deleted > 0 ? `Đã xóa ${fmtNum(deleted)} lịch của file "${b.filename}".` : "Đã xóa khỏi lịch sử.");
  }

  async function deleteMonth(m: MonthStat) {
    const ok = await confirm({
      title: `Xóa toàn bộ lịch tháng ${fmtMonth(m.month)}?`,
      message: `${fmtNum(m.count)} lịch xét xử trong ${m.days} ngày của tháng này sẽ bị xóa khỏi hệ thống, dù được nhập từ file nào, và không thể khôi phục. Sau đó bạn có thể nhập lại file của tháng này.`,
      tone: "danger",
      confirmText: `Xóa tháng ${fmtMonth(m.month)}`,
    });
    if (!ok) return;
    const deleted = await callDelete({ month: m.month }, `m:${m.month}`);
    if (deleted !== null) toast.success(`Đã xóa ${fmtNum(deleted)} lịch của tháng ${fmtMonth(m.month)}.`);
  }

  const clearFile = () => { setFile(null); setPreview(null); setMessage(null); setFileError(""); };

  /** Nhận file từ hộp chọn hoặc kéo thả; kiểm tra giống phía máy chủ để báo lỗi ngay */
  function pickFile(f: File | null | undefined) {
    if (!f) return;
    if (!/\.xlsx$/i.test(f.name)) {
      setFileError("Chỉ nhận file Excel .xlsx. Nếu file là .xls hoặc .csv, hãy mở bằng Excel và lưu lại thành .xlsx.");
      return;
    }
    if (f.size > MAX_BYTES) {
      setFileError("File quá lớn (tối đa 10 MB).");
      return;
    }
    setFileError("");
    setFile(f);
    setPreview(null);
    setMessage(null);
  }

  const dropProps = {
    onDragEnter: (e: React.DragEvent) => { e.preventDefault(); dragDepth.current += 1; setDragging(true); },
    onDragOver: (e: React.DragEvent) => e.preventDefault(),
    onDragLeave: () => { dragDepth.current = Math.max(0, dragDepth.current - 1); if (dragDepth.current === 0) setDragging(false); },
    onDrop: (e: React.DragEvent) => { e.preventDefault(); dragDepth.current = 0; setDragging(false); pickFile(e.dataTransfer.files?.[0]); },
  };

  /* ---------- Trạng thái từng bước ---------- */
  const s1: StepState = file ? "done" : "active";
  const s2: StepState = !file ? "locked" : preview ? "done" : "active";
  const s3: StepState = preview ? "active" : "locked";

  const monthsDesc = useMemo(() => [...months].sort((a, b) => b.month.localeCompare(a.month)), [months]);
  const totalHearings = months.reduce((a, m) => a + m.count, 0);
  const maxCount = Math.max(1, ...months.map((m) => m.count));

  const st = preview?.stats;
  const tooManyErrors = (preview?.errors.length ?? 0) > 5;

  return (
    <main className="max-w-6xl space-y-5">
      {/* ---------- Kết quả lần nhập vừa xong ---------- */}
      {message && (
        <div role="status" className={`flex items-start gap-3 border-2 px-4 py-3.5 text-sm ${message.ok ? "border-ink bg-ink text-paper" : "border-red-300 bg-red-50 text-red-800"}`}>
          {message.ok ? <IconCheck className="mt-0.5 h-5 w-5 shrink-0" /> : <IconAlert className="mt-0.5 h-5 w-5 shrink-0" />}
          <p className="min-w-0 flex-1 leading-relaxed">{message.text}</p>
          <button type="button" onClick={() => setMessage(null)} aria-label="Đóng thông báo" className="shrink-0 px-1 text-lg leading-none opacity-70 hover:opacity-100">×</button>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* ================= Trái: luồng 3 bước ================= */}
        <div className="min-w-0 space-y-4 lg:col-span-8">
          {/* ---- Bước 1: chọn file ---- */}
          <Step
            n={1}
            title="Chọn file Excel"
            state={s1}
            aside={file && <span className="hidden font-mono text-[11px] text-[var(--muted)] sm:inline">{fmtSize(file.size)}</span>}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }}
            />
            <div {...dropProps}>
              {!file ? (
                <div
                  role="button"
                  tabIndex={0}
                  aria-label="Chọn file Excel .xlsx từ máy"
                  onClick={() => inputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      inputRef.current?.click();
                    }
                  }}
                  className={`flex cursor-pointer flex-col items-center gap-3 border-2 border-dashed px-5 py-7 text-center transition-colors sm:flex-row sm:text-left ${
                    dragging ? "border-ink bg-ink text-paper" : "border-[var(--line)] bg-[var(--page)]/40 hover:border-ink/60 hover:bg-[var(--page)]"
                  } ${fileError ? "!border-red-600" : ""}`}
                >
                  <span className={`flex h-14 w-14 shrink-0 items-center justify-center border ${dragging ? "border-paper" : "border-ink bg-paper text-[var(--ink)]"}`}>
                    <IconUpload className="h-6 w-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-serif text-xl font-black">{dragging ? "Thả file vào đây" : "Kéo file Excel vào đây"}</span>
                    <span className={`mt-0.5 block text-sm ${dragging ? "text-paper/80" : "text-[var(--muted)]"}`}>
                      hoặc <span className="font-semibold underline underline-offset-2">chọn file từ máy</span>
                    </span>
                  </span>
                  <span className={`font-mono text-[11px] uppercase tracking-widest ${dragging ? "text-paper/80" : "text-[var(--muted)]"}`}>.xlsx · tối đa 10 MB</span>
                </div>
              ) : (
                <div className={`flex flex-wrap items-center gap-x-4 gap-y-3 border border-ink p-3.5 transition-colors ${dragging ? "bg-[var(--page)]" : "bg-white"}`}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-ink text-paper"><IconFile className="h-5 w-5" /></span>
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="truncate font-semibold" title={file.name}>{file.name}</p>
                    <p className="text-xs text-[var(--muted)]">{fmtSize(file.size)}{dragging ? " · thả để thay bằng file mới" : ""}</p>
                  </div>
                  <div className="flex gap-2">
                    <button type="button" className={btnGhost} disabled={busy} onClick={() => inputRef.current?.click()}>Đổi file</button>
                    <button type="button" className={btnGhost} disabled={busy} onClick={clearFile}>Bỏ chọn</button>
                  </div>
                </div>
              )}
            </div>
            {fileError && <p role="alert" className="mt-2.5 border-l-4 border-red-600 bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{fileError}</p>}
          </Step>

          {/* ---- Bước 2: đọc thử ---- */}
          <Step
            n={2}
            title="Đọc thử và kiểm tra"
            state={s2}
            aside={
              preview && (
                <button type="button" onClick={runPreview} disabled={busy} className={`${btnGhost} !min-h-[34px] px-3 text-xs`}>
                  <IconRefresh className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} /> Đọc lại
                </button>
              )
            }
          >
            {!preview ? (
              <div className="flex flex-wrap items-center gap-4">
                <button className={btnPrimary} disabled={!file || busy} onClick={runPreview}>
                  {busy ? <IconSpinner className="h-4 w-4 animate-spin" /> : <IconFile className="h-4 w-4" />}
                  {busy ? "Đang đọc file…" : "Đọc thử file"}
                </button>
                <p className="min-w-0 flex-1 basis-56 text-xs leading-relaxed text-[var(--muted)]">Hệ thống kiểm tra từng dòng và cho bạn xem trước. Chưa có gì được lưu cho tới bước 3.</p>
              </div>
            ) : (
              st && (
                <div className="space-y-4">
                  <p className="flex items-center gap-2 text-sm">
                    <IconFile className="h-4 w-4 shrink-0 text-[var(--muted)]" />
                    <b className="truncate">{preview.filename}</b>
                  </p>

                  {/* Số liệu */}
                  <div className="grid grid-cols-2 divide-x divide-[var(--line)] border border-[var(--line)] sm:grid-cols-4">
                    <Kpi label="Dòng hợp lệ" value={st.validRows} />
                    <Kpi label="Thêm mới" value={st.wouldInsert} />
                    <Kpi label="Cập nhật" value={st.wouldUpdate} />
                    <Kpi label="Dòng lỗi" value={st.errorRows} tone="bad" />
                  </div>

                  <p className="border-l-4 border-ink bg-[var(--page)] px-3.5 py-2.5 text-sm leading-relaxed">
                    Lịch từ <b>{vnDate(st.dateFrom)}</b> đến <b>{vnDate(st.dateTo)}</b> ({fmtNum(st.dayCount)} ngày). Hệ thống đang có{" "}
                    <b>{fmtNum(st.existingInSameDays)}</b> phiên xét xử của các ngày này.
                  </p>

                  {/* Vấn đề cần xem */}
                  {(preview.errors.length > 0 || (preview.newCategories?.length ?? 0) > 0 || preview.warnings.length > 0) && (
                    <div className="space-y-2.5">
                      {preview.errors.length > 0 && (
                        <Issue tone="bad" title="Dòng bị bỏ qua" count={preview.errors.length} defaultOpen={!tooManyErrors}>
                          <ul className="max-h-44 space-y-1 overflow-y-auto">
                            {preview.errors.map((e) => (
                              <li key={e.row}><b className="font-mono">Dòng {e.row}:</b> {e.messages.join("; ")}</li>
                            ))}
                          </ul>
                        </Issue>
                      )}
                      {preview.newCategories && preview.newCategories.length > 0 && (
                        <Issue tone="info" title="Loại án mới sẽ tự thêm vào mục Loại án" count={preview.newCategories.length} defaultOpen>
                          <p className="leading-relaxed">
                            {preview.newCategories.map((c) => `${c.code} (${fmtNum(c.count)} dòng)`).join(", ")}. Tên loại án tạm lấy theo mã; bạn đổi tên, màu hoặc xóa ở trang Loại án.
                          </p>
                        </Issue>
                      )}
                      {preview.warnings.length > 0 && (
                        <Issue tone="warn" title="Cảnh báo (vẫn nhập được)" count={preview.warnings.length}>
                          <ul className="max-h-44 space-y-1 overflow-y-auto">
                            {preview.warnings.map((w, i) => (
                              <li key={i}>{w.row ? <b className="font-mono">Dòng {w.row}: </b> : null}{w.message}</li>
                            ))}
                          </ul>
                        </Issue>
                      )}
                    </div>
                  )}

                  {/* Dữ liệu mẫu */}
                  <div>
                    <p className={`${kicker} mb-1.5`}>Xem trước {preview.sample.length} dòng đầu</p>
                    <div className="max-h-72 overflow-auto border border-[var(--line)]">
                      <table className="w-full min-w-[34rem] text-left text-xs">
                        <thead className="sticky top-0 bg-[var(--page)] text-[var(--muted)]">
                          <tr>
                            {["Ngày", "Giờ", "Phòng", "Số hồ sơ", "Tên hồ sơ"].map((h) => (
                              <th key={h} className="px-3 py-2 font-mono text-[10px] font-bold uppercase tracking-wider">{h}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {preview.sample.map((r, i) => (
                            <tr key={i} className="border-t border-[var(--line)] odd:bg-paper even:bg-[var(--page)]/50">
                              <td className="whitespace-nowrap px-3 py-2 font-mono">{vnDate(r.dateKey)}</td>
                              <td className="whitespace-nowrap px-3 py-2 font-mono">{r.time}</td>
                              <td className="px-3 py-2">{r.roomLabel}</td>
                              <td className="whitespace-nowrap px-3 py-2 font-mono">{r.caseNumber}</td>
                              <td className="px-3 py-2">{r.title}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )
            )}
          </Step>

          {/* ---- Bước 3: cách nhập ---- */}
          <Step n={3} title="Chọn cách nhập và nhập" state={s3}>
            {preview && st && (
              <div className="space-y-4">
                <div role="radiogroup" aria-label="Cách nhập" className="grid gap-3 sm:grid-cols-2">
                  <ModeCard
                    selected={mode === "upsert"}
                    onSelect={() => setMode("upsert")}
                    title="Thêm và cập nhật"
                    description="Dòng trùng (ngày, giờ, phòng, số hồ sơ) được cập nhật, dòng mới được thêm. Lịch cũ không bị xóa."
                    effect={`→ Thêm ${fmtNum(st.wouldInsert)}, cập nhật ${fmtNum(st.wouldUpdate)}, không xóa gì`}
                  />
                  <ModeCard
                    selected={mode === "replace"}
                    onSelect={() => setMode("replace")}
                    title="Thay thế theo ngày"
                    tag="Cẩn thận"
                    description="Xóa toàn bộ lịch của các ngày có trong file rồi nạp lại. Chỉ chọn khi file là bản đầy đủ mới nhất."
                    effect={`→ Xóa ${fmtNum(st.existingInSameDays)} phiên cũ, nạp ${fmtNum(st.validRows)} dòng`}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <button className={btnPrimary} disabled={busy || st.validRows === 0} onClick={runCommit}>
                    {busy ? <IconSpinner className="h-4 w-4 animate-spin" /> : <IconUpload className="h-4 w-4" />}
                    {busy ? "Đang nhập…" : "Nhập vào hệ thống"}
                  </button>
                  {st.validRows === 0 && <p className="text-xs font-semibold text-accent">File không có dòng hợp lệ nào để nhập.</p>}
                </div>
              </div>
            )}
          </Step>
        </div>

        {/* ================= Phải: dữ liệu đang có ================= */}
        <aside className="lg:col-span-4 lg:self-start">
          <section className="border border-[var(--line)] border-t-4 border-t-ink bg-paper lg:sticky lg:top-20" aria-label="Dữ liệu trong hệ thống">
            <header className="flex items-start justify-between gap-3 px-4 pb-3 pt-4">
              <div className="min-w-0">
                <h2 className="flex items-center gap-2 font-serif text-lg font-black"><IconDb className="h-4 w-4" /> Trong hệ thống</h2>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  {historyLoading && months.length === 0 ? "Đang tải…" : <><b className="text-[var(--ink)]">{fmtNum(totalHearings)}</b> lịch · {months.length} tháng</>}
                </p>
              </div>
              <button type="button" onClick={loadHistory} aria-label="Làm mới" title="Làm mới" className="flex h-8 w-8 shrink-0 items-center justify-center text-[var(--muted)] hover:bg-[var(--page)] hover:text-[var(--ink)]">
                <IconRefresh className={`h-4 w-4 ${historyLoading ? "animate-spin" : ""}`} />
              </button>
            </header>

            <div role="tablist" aria-label="Dữ liệu" className="grid grid-cols-2 border-y border-[var(--line)]">
              {([["months", "Theo tháng", months.length], ["history", "Lịch sử nhập", history.length]] as const).map(([id, label, n]) => (
                <button
                  key={id}
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`min-h-[40px] text-sm font-semibold transition-colors ${id === "history" ? "border-l border-[var(--line)]" : ""} ${tab === id ? "bg-ink text-paper" : "hover:bg-[var(--page)]"}`}
                >
                  {label} <span className={`text-xs font-medium ${tab === id ? "text-paper/70" : "text-[var(--muted)]"}`}>{n}</span>
                </button>
              ))}
            </div>

            {tab === "months" ? (
              <>
                {historyLoading && months.length === 0 ? (
                  <p className="flex items-center gap-2 px-4 py-6 text-sm text-[var(--muted)]"><IconSpinner className="h-4 w-4 animate-spin" /> Đang tải…</p>
                ) : months.length === 0 ? (
                  <p className="px-4 py-8 text-center text-sm text-[var(--muted)]">Chưa có lịch xét xử nào trong hệ thống.</p>
                ) : (
                  <ul className="max-h-[26rem] overflow-y-auto">
                    {monthsDesc.map((m) => {
                      const del = deletingKey === `m:${m.month}`;
                      return (
                        <li key={m.month} className="flex items-center gap-3 border-b border-[var(--page)] px-4 py-3 last:border-b-0">
                          <div className="w-14 shrink-0">
                            <p className="font-serif text-xl font-black leading-none tabular-nums">{m.month.slice(5)}</p>
                            <p className="mt-0.5 font-mono text-[10px] text-[var(--muted)]">{m.month.slice(0, 4)}</p>
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="h-1.5 bg-[var(--page)]" aria-hidden>
                              <div className="h-full bg-ink" style={{ width: `${Math.max(4, (m.count / maxCount) * 100)}%` }} />
                            </div>
                            <p className="mt-1.5 text-xs text-[var(--muted)]"><b className="text-[var(--ink)]">{fmtNum(m.count)}</b> lịch · {m.days} ngày</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => deleteMonth(m)}
                            disabled={del}
                            aria-label={`Xóa tháng ${fmtMonth(m.month)}`}
                            title="Xóa tháng này"
                            className="flex h-9 w-9 shrink-0 items-center justify-center text-[var(--muted)] transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-40"
                          >
                            {del ? <IconSpinner className="h-4 w-4 animate-spin" /> : <IconTrash className="h-4 w-4" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
                <p className="border-t border-[var(--line)] bg-[var(--page)]/60 px-4 py-2.5 text-xs leading-relaxed text-[var(--muted)]">
                  Cập nhật một tháng: nhập file mới bằng cách <b className="text-[var(--ink)]">Thay thế theo ngày</b>. Bỏ hẳn một tháng: bấm biểu tượng thùng rác.
                </p>
              </>
            ) : (
              <>
                {historyLoading && history.length === 0 && (
                  <p className="flex items-center gap-2 px-4 py-6 text-sm text-[var(--muted)]"><IconSpinner className="h-4 w-4 animate-spin" /> Đang tải lịch sử…</p>
                )}
                {!historyLoading && history.length === 0 && <p className="px-4 py-8 text-center text-sm text-[var(--muted)]">Chưa có lần nhập dữ liệu nào.</p>}
                {history.length > 0 && (
                  <ul className="max-h-[30rem] overflow-y-auto">
                    {history.map((b) => <HistoryRow key={b._id} batch={b} onDelete={deleteBatch} deleting={deletingKey === b._id} />)}
                  </ul>
                )}
              </>
            )}
          </section>
        </aside>
      </div>
    </main>
  );
}