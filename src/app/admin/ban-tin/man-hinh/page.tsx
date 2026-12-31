"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAdminKey } from "../../AdminShell";
import { useDialog } from "../../AdminDialog";
import { mediaUrl } from "@/lib/media";
import { isBoard } from "@/lib/boards";

/* ------------------------------------------------------------------ */
/*  Quản lý màn hình TV của trang /ban-tin                               */
/*  Bố cục: thanh chọn TV (ngang) → bên trái "Cài đặt" của TV, bên phải "Tab hiển thị" → thanh Lưu dính đáy.  */
/*  TV mở /ban-tin lần đầu tự hiện trong danh sách; đổi cấu hình xong TV tự nhận trong ~15 giây.            */
/* ------------------------------------------------------------------ */
type Cat = { key: string; label: string; active: boolean };
type Tab = { categoryKey: string; seconds: number };
type Mode = "manual" | "auto";
type SlideMode = "off" | "mix" | "only";
type SlideFit = "contain" | "cover";
type Slide = { url: string; name: string; type: "image" | "video"; seconds: number; active: boolean };
type Screen = { _id: string; deviceId: string; name: string; mode: Mode; tabs: Tab[]; lastSeenAt: string | null; info: string; slideMode?: SlideMode; slideFit?: SlideFit; slides?: Slide[] };
type Row = { key: string; seconds: number }; // chỉ gồm các tab ĐƯỢC CHỌN, theo đúng thứ tự trên TV
type Draft = { name: string; mode: Mode; rows: Row[]; slideMode: SlideMode; slideFit: SlideFit; slides: Slide[] };

const DEFAULT_SECONDS = 30;
const MIN_S = 5;
const MAX_S = 3600;
const PRESETS = [10, 15, 20, 30, 60];
const ONLINE_MS = 60_000; // TV báo "đang mở" mỗi ~15 giây; quá 60 giây không báo = ngoại tuyến
const POLL_MS = 10_000;

/* ----- Bộ nút/ô nhập dùng chung (cùng chiều cao, cùng viền) ----- */
const btnPrimary = "inline-flex h-10 items-center justify-center gap-2 bg-ink px-5 text-sm font-semibold text-paper transition-colors hover:bg-accent active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40";
const btn = "inline-flex h-9 items-center justify-center gap-1.5 border border-neutral-300 bg-white px-3 text-sm font-semibold text-[var(--ink)] transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-40";
const btnDanger = "inline-flex h-9 items-center justify-center gap-1.5 border border-red-300 bg-white px-3 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50";
const field = "h-9 w-full border border-neutral-300 bg-white px-3 text-sm transition-colors placeholder:text-neutral-400 focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/15";
// Nhãn nhỏ của từng nhóm cài đặt: chữ thường, đậm vừa, dễ đọc (không viết hoa toàn bộ)
const eyebrow = "text-[13px] font-semibold text-[var(--ink)]";

const clampS = (n: number) => Math.min(MAX_S, Math.max(MIN_S, Math.round(n) || DEFAULT_SECONDS));
const fmtDur = (sec: number) => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return !m ? `${s} giây` : s ? `${m} phút ${s} giây` : `${m} phút`;
};
const ago = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} giây trước`;
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`;
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`;
  return `${Math.floor(s / 86400)} ngày trước`;
};
const isOnline = (s: Screen, nowMs: number) => !!s.lastSeenAt && nowMs - new Date(s.lastSeenAt).getTime() < ONLINE_MS;

/** Cấu hình đã lưu → bản nháp để sửa. Chưa cấu hình (tabs rỗng) = đang hiện tất cả danh mục đang bật. */
function toDraft(s: Screen, cats: Cat[]): Draft {
  const known = new Set(cats.map((c) => c.key));
  const picked: Tab[] = s.tabs.length ? s.tabs : cats.filter((c) => c.active).map((c) => ({ categoryKey: c.key, seconds: DEFAULT_SECONDS }));
  return { name: s.name, mode: s.mode, rows: picked.filter((t) => known.has(t.categoryKey)).map((t) => ({ key: t.categoryKey, seconds: t.seconds })), slideMode: s.slideMode || "off", slideFit: s.slideFit || "contain", slides: (s.slides || []).map((x) => ({ url: x.url, name: x.name || "", type: x.type, seconds: x.seconds || 10, active: x.active !== false })) };
}

/* ---------- Khung có tiêu đề: dùng chung cho mọi khối ---------- */
function Panel({ title, aside, children, defaultOpen = true }: { title: React.ReactNode; aside?: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="rounded-xl border border-neutral-200 bg-white shadow-sm">
      <header className="flex min-h-[52px] flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
        <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span aria-hidden className={`text-neutral-500 transition-transform duration-300 motion-reduce:transition-none ${open ? "rotate-90" : ""}`}>▶</span>
          <h2 className="text-base font-bold leading-tight">{title}</h2>
        </button>
        {aside}
      </header>
      {/* Chỉ ẩn đi để việc đang tải ảnh không bị mất khi thu gọn */}
      <div className={`grid transition-[grid-template-rows,opacity,visibility] duration-300 ease-[cubic-bezier(.22,1,.36,1)] motion-reduce:transition-none ${open ? "visible grid-rows-[1fr] opacity-100" : "invisible grid-rows-[0fr] opacity-0"}`}>
        <div className="min-h-0 overflow-hidden"><div className="border-t border-neutral-200 p-4">{children}</div></div>
      </div>
    </section>
  );
}

/* ---------- Ô nhập số giây: gõ tự do, rời ô thì tự kẹp về 5–3600 ---------- */
function Seconds({ value, onChange, compact = false, label, placeholder = "—" }: { value: number | ""; onChange: (n: number) => void; compact?: boolean; label: string; placeholder?: string }) {
  const [text, setText] = useState<string | null>(null); // khác null = đang gõ
  const cur = typeof value === "number" ? value : DEFAULT_SECONDS;
  const step = (d: number) => onChange(clampS(cur + d));
  const stepBtn = "h-9 w-8 shrink-0 text-base leading-none transition-colors hover:bg-[var(--page)] disabled:cursor-not-allowed disabled:opacity-30";
  return (
    <span className="inline-flex items-stretch border border-neutral-300 bg-paper focus-within:ring-2 focus-within:ring-[var(--brand)]/20">
      {!compact && <button type="button" className={stepBtn} onClick={() => step(-5)} disabled={typeof value === "number" && value <= MIN_S} aria-label="Giảm 5 giây">−</button>}
      <input type="number" inputMode="numeric" min={MIN_S} max={MAX_S} step={5} aria-label={label} placeholder={placeholder}
        className={`${compact ? "h-8 w-14" : "h-9 w-16 border-x border-neutral-300"} bg-paper text-center font-mono text-sm font-semibold focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none`}
        value={text ?? (value === "" ? "" : String(value))}
        onFocus={() => setText(value === "" ? "" : String(value))}
        onChange={(e) => { setText(e.target.value); const n = Number(e.target.value); if (e.target.value !== "" && Number.isFinite(n)) onChange(n); }}
        onBlur={() => { setText(null); if (value !== "") onChange(clampS(Number(value))); }} />
      {!compact && <button type="button" className={stepBtn} onClick={() => step(5)} disabled={typeof value === "number" && value >= MAX_S} aria-label="Tăng 5 giây">+</button>}
    </span>
  );
}

/* ---------- Dải thời gian một vòng: mỗi tab một đoạn, dài theo số giây ---------- */
function LoopStrip({ rows, label }: { rows: Row[]; label: (k: string) => string }) {
  const total = rows.reduce((s, r) => s + clampS(r.seconds), 0);
  return (
    <div className="flex h-8 overflow-hidden border border-ink" role="img" aria-label={`Một vòng ${fmtDur(total)}`}>
      {rows.map((r, i) => (
        <div key={r.key} style={{ flexGrow: clampS(r.seconds), flexBasis: 0 }} title={`${label(r.key)} · ${clampS(r.seconds)}s`}
          className={`flex min-w-0 items-center justify-center overflow-hidden px-1 font-mono text-[10px] font-bold ${i % 2 ? "bg-neutral-300 text-ink" : "bg-ink text-paper"}`}>
          <span className="truncate">{label(r.key)}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- Khối "Cài đặt" (cột trái) ---------- */
function Settings({ s, draft, online, nowMs, onChange, onIdentify, onDelete }: {
  s: Screen; draft: Draft; online: boolean; nowMs: number;
  onChange: (d: Draft) => void; onIdentify: () => void; onDelete: () => void;
}) {
  const auto = draft.mode === "auto";
  const last = s.lastSeenAt ? new Date(s.lastSeenAt).getTime() : 0;
  const url = typeof window !== "undefined" ? `${window.location.origin}/ban-tin?tv=${s.deviceId}` : "";
  const total = draft.rows.reduce((sum, r) => sum + clampS(r.seconds), 0);
  const uniform = draft.rows.length > 0 && draft.rows.every((r) => r.seconds === draft.rows[0].seconds);
  const setAll = (n: number) => onChange({ ...draft, rows: draft.rows.map((r) => ({ ...r, seconds: n })) });
  const seg = (on: boolean) => `h-10 flex-1 border px-3 text-sm font-semibold transition-colors ${on ? "border-ink bg-ink text-paper" : "border-neutral-300 bg-paper hover:bg-[var(--page)]"}`;

  return (
    <Panel title="Cài đặt màn hình" defaultOpen={false} aside={<span className="text-sm text-neutral-600">{online ? "Đang chạy" : "Ngoại tuyến"} · {auto ? "Tự chuyển" : "Đứng yên"}</span>}>
      <div className="grid items-start gap-5 md:grid-cols-2 xl:grid-cols-3">
        <div>
          <label className={eyebrow} htmlFor="tv-name">Tên màn hình</label>
          <input id="tv-name" className={`${field} mt-1.5 h-10 text-base font-bold`} value={draft.name} maxLength={60} placeholder="VD: TV sảnh tầng 1" onChange={(e) => onChange({ ...draft, name: e.target.value })} />
          <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 font-mono text-[11px] text-[var(--muted)]">
            <span className={`inline-flex items-center gap-1.5 font-bold uppercase ${online ? "text-green-700" : ""}`}>
              <span className={`h-2 w-2 rounded-full ${online ? "animate-pulse bg-green-600" : "bg-neutral-400"}`} />
              {online ? "Đang chạy" : last ? `Ngoại tuyến · ${ago(nowMs - last)}` : "Chưa từng mở"}
            </span>
            {s.info && <span>{s.info.replace("x", " × ")}</span>}
          </p>
        </div>

        <div>
          <p className={eyebrow}>Chế độ chạy</p>
          <div className="mt-1.5 flex gap-1.5" role="group" aria-label="Chế độ chạy">
            <button type="button" className={seg(!auto)} aria-pressed={!auto} onClick={() => onChange({ ...draft, mode: "manual" })}>Đứng yên</button>
            <button type="button" className={seg(auto)} aria-pressed={auto} onClick={() => onChange({ ...draft, mode: "auto" })}>Tự chuyển</button>
          </div>
          <p className="mt-1.5 text-xs text-[var(--muted)]">{auto ? "Tự sang tab kế sau số giây đã đặt, hết vòng quay lại tab đầu. Đang xem to một card thì tạm dừng." : "Giữ nguyên tab, chỉ đổi khi có người bấm."}</p>
        {auto && (
          <div className="mt-3 border border-neutral-300 bg-[var(--page)]/50 p-3">
            <p className={eyebrow}>Mỗi tab hiện</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <Seconds value={uniform ? draft.rows[0].seconds : ""} placeholder="Riêng" onChange={setAll} label="Số giây cho mọi tab" />
              <span className="text-sm">giây</span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1" role="group" aria-label="Chọn nhanh">
              {PRESETS.map((n) => (
                <button key={n} type="button" aria-pressed={uniform && draft.rows[0].seconds === n} onClick={() => setAll(n)}
                  className={`h-8 min-w-[2.75rem] border px-2 font-mono text-xs font-semibold transition-colors ${uniform && draft.rows[0].seconds === n ? "border-ink bg-ink text-paper" : "border-neutral-300 bg-paper hover:bg-[var(--page)]"}`}>{n}s</button>
              ))}
            </div>
            <p className="mt-2 text-xs text-[var(--muted)]">
              {draft.rows.length > 1 ? <>Một vòng <b className="text-ink">{fmtDur(total)}</b>. </> : null}
              {uniform ? "Muốn tab nào lâu hơn thì sửa số giây của riêng tab đó bên dưới." : "Các tab đang có số giây khác nhau — bấm một mốc để đặt lại bằng nhau."}
            </p>
          </div>
        )}
        </div>

        <div>
          <p className={eyebrow}>Thao tác</p>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <button type="button" className={`${btn} whitespace-nowrap`} onClick={onIdentify} disabled={!online} title={online ? "TV hiện to tên của nó vài giây để biết là cái nào" : "TV đang ngoại tuyến"}>Nhận diện</button>
            <a href={url} target="_blank" rel="noreferrer" className={`${btn} whitespace-nowrap`} title="Mở trang Bản tin với danh tính của TV này">Mở trang TV ↗</a>
          </div>
          <details className="group mt-2">
            <summary className="cursor-pointer list-none text-xs text-[var(--muted)] marker:hidden hover:text-ink [&::-webkit-details-marker]:hidden">
              Link riêng giữ đúng danh tính TV dù bị xóa dữ liệu trình duyệt <span className="inline-block transition-transform group-open:rotate-180" aria-hidden>▾</span>
            </summary>
            <input readOnly className={`${field} mt-1.5 font-mono text-xs text-[var(--muted)]`} value={url} aria-label="Đường dẫn mở trên TV" onFocus={(e) => e.currentTarget.select()} />
            <p className="mt-1 font-mono text-[10px] text-[var(--muted)]">Mã: {s.deviceId}</p>
          </details>
        </div>

      </div>
      <div className="mt-4 flex justify-end border-t border-neutral-200 pt-3"><button type="button" className={btnDanger} onClick={onDelete}>Xóa màn hình này</button></div>
    </Panel>
  );
}

/* ---------- Khối "Hình nền trình chiếu" (toàn màn hình) ---------- */
const SLIDE_DEFAULT_S = 10;
const MAX_SLIDES = 50;
const SLIDE_IMG_MAX = 15 * 1024 * 1024;
const SLIDE_VID_MAX = 150 * 1024 * 1024;
const isVideoName = (n: string) => /\.(mp4|m4v|webm|mov)$/i.test(n);
const isImageName = (n: string) => /\.(jpe?g|png|webp|gif)$/i.test(n);
const SLIDE_MODE_LABEL: Record<SlideMode, string> = { off: "Đang tắt", mix: "Xen kẽ bản tin", only: "Chỉ hình nền" };

function SlidesPanel({ draft, onChange, adminKey, online, otherCount, onCopyAll }: { draft: Draft; onChange: (d: Draft) => void; adminKey: string; online: boolean; otherCount: number; onCopyAll: () => void }) {
  const { toast } = useDialog();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [over, setOver] = useState(false);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const slides = draft.slides;
  const activeN = slides.filter((x) => x.active).length;
  const set = (patch: Partial<Draft>) => onChange({ ...draftRef.current, ...patch });
  const setSlides = (list: Slide[]) => set({ slides: list });
  const setOne = (i: number, patch: Partial<Slide>) => setSlides(draftRef.current.slides.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const move = (from: number, to: number) => {
    const list = [...draftRef.current.slides];
    if (to < 0 || to >= list.length) return;
    const [m] = list.splice(from, 1);
    list.splice(to, 0, m);
    setSlides(list);
  };
  const imgs = slides.filter((x) => x.type === "image");
  const allSec = imgs.length > 0 && imgs.every((x) => x.seconds === imgs[0].seconds) ? imgs[0].seconds : "";

  async function addFiles(files: File[]) {
    const okFiles = files.filter((f) => isImageName(f.name) || isVideoName(f.name) || f.type.startsWith("image/") || f.type.startsWith("video/"));
    if (okFiles.length < files.length) toast.error("Chỉ nhận ảnh (jpg, png, webp, gif) hoặc video (mp4, webm, mov).");
    const room = MAX_SLIDES - draftRef.current.slides.length;
    if (room <= 0) return toast.error(`Tối đa ${MAX_SLIDES} hình cho mỗi màn hình.`);
    const take = okFiles.sort((a, b) => a.name.localeCompare(b.name, "vi", { numeric: true })).slice(0, room);
    if (!take.length) return;
    setBusy({ done: 0, total: take.length });
    const errs: string[] = [];
    const added: Slide[] = [];
    for (const f of take) {
      try {
        const video = isVideoName(f.name) || f.type.startsWith("video/");
        if (f.size === 0) throw new Error(`"${f.name}" là tệp rỗng.`);
        if (f.size > (video ? SLIDE_VID_MAX : SLIDE_IMG_MAX)) throw new Error(`"${f.name}" vượt quá ${video ? "150MB" : "15MB"}.`);
        const r = await fetch("/api/admin/bulletin/upload", { method: "POST", headers: { "x-admin-key": adminKey, "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(f.name) }, body: f });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.url) throw new Error(d.error || `Tải "${f.name}" thất bại.`);
        added.push({ url: d.url, name: d.originalName || f.name, type: d.fileType === "video" ? "video" : "image", seconds: SLIDE_DEFAULT_S, active: true });
      } catch (e) {
        errs.push((e as Error).message);
      }
      setBusy((b) => (b ? { ...b, done: b.done + 1 } : b));
    }
    setBusy(null);
    if (added.length) {
      const turnedOn = draftRef.current.slideMode === "off";
      set({ slides: [...draftRef.current.slides, ...added], slideMode: turnedOn ? "only" : draftRef.current.slideMode });
      if (!errs.length) toast.success(`Đã thêm ${added.length} hình${turnedOn ? " và tự bật “Chỉ hình nền”" : ""}. Bấm “Lưu cấu hình” để TV nhận.`);
    }
    if (errs.length) toast.error(errs.slice(0, 2).join(" · "));
  }

  const seg = (on: boolean) => `h-9 flex-1 whitespace-nowrap border px-2.5 text-sm font-semibold transition-colors ${on ? "border-ink bg-ink text-paper" : "border-neutral-300 bg-paper hover:bg-[var(--page)]"}`;
  const iconB = "inline-flex h-8 w-full items-center justify-center border border-neutral-300 bg-paper text-sm hover:bg-[var(--page)] disabled:opacity-30";

  return (
    <Panel
      title={<span className="inline-flex flex-wrap items-center gap-x-2.5"><span>Hình nền trình chiếu</span><span className="inline-flex items-center gap-1.5 normal-case tracking-normal text-ink"><span className={`h-2 w-2 rounded-full ${online ? "bg-green-600" : "bg-neutral-400"}`} /><b>{draft.name || "TV chưa đặt tên"}</b></span></span>}
      aside={<span className={`border px-2 py-0.5 font-mono text-[11px] font-bold uppercase ${draft.slideMode === "off" ? "border-neutral-400 text-[var(--muted)]" : "border-ink bg-ink text-paper"}`}>{SLIDE_MODE_LABEL[draft.slideMode]}{slides.length ? ` · ${activeN}/${slides.length} hình` : ""}</span>}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
          <div className="w-full">
            <p className={eyebrow}>Cách chiếu</p>
            <div className="mt-1 flex max-w-md gap-1" role="group" aria-label="Cách chiếu hình nền">
              {([["off", "Tắt"], ["mix", "Xen kẽ"], ["only", "Chỉ hình nền"]] as [SlideMode, string][]).map(([m, l]) => (
                <button key={m} type="button" className={seg(draft.slideMode === m)} aria-pressed={draft.slideMode === m} onClick={() => set({ slideMode: m })}>{l}</button>
              ))}
            </div>
            <p className="mt-1 text-sm text-neutral-600">{draft.slideMode === "off" ? "Chỉ hiện bản tin." : draft.slideMode === "mix" ? "Hết một vòng tab thì chiếu hình." : "Chiếu hình toàn màn hình, lặp mãi."}</p>
          </div>
          <div className="min-w-[14rem]">
            <p className={eyebrow}>Vừa khung hình</p>
            <div className="mt-1 flex gap-1" role="group" aria-label="Cách vừa khung hình">
              <button type="button" className={seg(draft.slideFit === "contain")} aria-pressed={draft.slideFit === "contain"} onClick={() => set({ slideFit: "contain" })} title="Không cắt hình, có thể có viền đen">Trọn hình</button>
              <button type="button" className={seg(draft.slideFit === "cover")} aria-pressed={draft.slideFit === "cover"} onClick={() => set({ slideFit: "cover" })} title="Lấp đầy màn hình, mép có thể bị cắt">Phủ kín</button>
            </div>
          </div>
        </div>
        {draft.slideMode === "mix" && draft.mode !== "auto" && <p role="alert" className="border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs text-red-800">Màn hình đang ở “Đứng yên” nên sẽ không chiếu xen kẽ. Đổi chế độ chạy sang “Tự chuyển” ở phần Cài đặt màn hình.</p>}

        <div className="flex flex-wrap items-center gap-2 border-t border-rule pt-3">
          <input ref={inputRef} type="file" multiple accept="image/*,video/*,.mp4,.m4v,.webm,.mov" className="hidden" onChange={(e) => { addFiles(Array.from(e.target.files || [])); e.target.value = ""; }} />
          <button type="button" className={`${btnPrimary} !h-9 !px-4`} disabled={!!busy || slides.length >= MAX_SLIDES} onClick={() => inputRef.current?.click()}>{busy ? `Đang tải ${busy.done}/${busy.total}…` : "+ Thêm hình / video"}</button>
          {imgs.length > 0 && (
            <span className="inline-flex items-center gap-1.5 text-sm">Mỗi ảnh <Seconds value={allSec} placeholder="Riêng" label="Số giây cho mọi ảnh" onChange={(n) => setSlides(slides.map((x) => (x.type === "image" ? { ...x, seconds: clampS(n) } : x)))} /> giây</span>
          )}
          {otherCount > 0 && slides.length > 0 && (
            <button type="button" className={`${btn} ml-auto`} onClick={onCopyAll} title="Chép cách chiếu + danh sách hình này sang mọi TV khác">Dùng cho {otherCount} TV khác</button>
          )}
        </div>

        <div
          className={`relative ${over ? "outline outline-2 outline-dashed outline-ink" : ""}`}
          onDragOver={(e) => { if (Array.from(e.dataTransfer.types || []).includes("Files")) { e.preventDefault(); setOver(true); } }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { if (!Array.from(e.dataTransfer.types || []).includes("Files")) return; e.preventDefault(); e.stopPropagation(); setOver(false); if (!busy) addFiles(Array.from(e.dataTransfer.files)); }}
        >
          {slides.length === 0 ? (
            <button type="button" onClick={() => inputRef.current?.click()} className="flex w-full flex-col items-center justify-center gap-0.5 border border-dashed border-neutral-300 px-6 py-8 text-center hover:bg-[var(--page)]">
              <span className="font-serif text-base font-black">Kéo thả ảnh / video vào đây hoặc bấm để chọn</span>
              <span className="text-xs text-[var(--muted)]">jpg, png, webp, mp4, webm · nên làm đúng tỉ lệ TV (thường 1920×1080) · ảnh ≤ 15MB, video ≤ 150MB</span>
            </button>
          ) : (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3">
              {slides.map((x, i) => (
                <li key={`${x.url}-${i}`} className={`border border-neutral-300 bg-white transition-colors hover:border-ink ${x.active ? "" : "opacity-60"}`}>
                  <div className="relative aspect-video overflow-hidden bg-black">
                    {x.type === "video" ? (
                      <video src={`${mediaUrl(x.url)}#t=0.1`} muted playsInline preload="metadata" className="pointer-events-none h-full w-full object-contain" />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={mediaUrl(x.url)} alt={x.name} title={x.name} loading="lazy" className={`h-full w-full ${draft.slideFit === "cover" ? "object-cover" : "object-contain"}`} />
                    )}
                    <span className="absolute left-1 top-1 bg-ink px-1.5 py-0.5 font-mono text-[10px] font-bold text-paper">{i + 1}{x.type === "video" ? " ▶" : ""}</span>
                    {!x.active && <span className="absolute right-1 top-1 bg-ink px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase text-paper">Ẩn</span>}
                  </div>
                  <div className="space-y-2 p-2">
                    <div className="flex items-center gap-2 text-xs">
                    {x.type === "image" ? <Seconds compact value={x.seconds} label={`Số giây hình ${i + 1}`} onChange={(n) => setOne(i, { seconds: clampS(n) })} /> : <span className="text-[var(--muted)]">Phát hết video</span>}
                      {x.type === "image" && <span>giây</span>}
                    </div>
                    <div className="grid grid-cols-4 gap-1">
                      <button type="button" className={iconB} disabled={i === 0} onClick={() => move(i, i - 1)} aria-label="Đưa lên trước" title="Đưa lên trước">←</button>
                      <button type="button" className={iconB} disabled={i === slides.length - 1} onClick={() => move(i, i + 1)} aria-label="Đưa ra sau" title="Đưa ra sau">→</button>
                      <button type="button" className={`${iconB} text-xs font-semibold ${x.active ? "" : "!border-ink !bg-ink !text-paper"}`} onClick={() => setOne(i, { active: !x.active })} aria-label={x.active ? "Tạm ẩn" : "Hiện lại"} title={x.active ? "Tạm ẩn, không chiếu hình này" : "Chiếu lại hình này"}>{x.active ? "Ẩn" : "Hiện"}</button>
                      <button type="button" className={`${iconB} text-xs font-semibold !border-red-300 text-red-700 hover:!bg-red-50`} onClick={() => setSlides(slides.filter((_, k) => k !== i))} aria-label="Xóa hình" title="Xóa khỏi danh sách">Xóa</button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  );
}

/* ---------- Khối "Tab hiển thị" (cột phải) ---------- */
// Các bảng riêng: màu trùng với màu bảng trên TV để khỏi nhầm với tab bản tin thường
const BOARD_STYLE: Record<string, { box: string; row: string }> = {
  "hoa-giai-vien": { box: "border-[#0b2a7a] bg-[#0b2a7a] text-white", row: "!bg-blue-50 shadow-[inset_6px_0_0_#0b2a7a]" },
  "thong-tin-toa-an": { box: "border-[#e0b800] bg-[#ffd814] text-[#14213d]", row: "!bg-yellow-50 shadow-[inset_6px_0_0_#e0b800]" },
  "bieu-mau": { box: "border-[#b5121b] bg-[#b5121b] text-white", row: "!bg-red-50 shadow-[inset_6px_0_0_#b5121b]" },
};

function TabsPanel({ cats, others, draft, onChange }: { cats: Cat[]; others: { s: Screen; d: Draft }[]; draft: Draft; onChange: (d: Draft) => void }) {
  const catBy = useMemo(() => new Map(cats.map((c) => [c.key, c])), [cats]);
  const label = (k: string) => catBy.get(k)?.label || k;
  const auto = draft.mode === "auto";
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const chosen = new Set(draft.rows.map((r) => r.key));
  const free = cats.filter((c) => !chosen.has(c.key));
  const setRows = (rows: Row[]) => onChange({ ...draft, rows });
  const setSec = (i: number, seconds: number) => setRows(draft.rows.map((r, k) => (k === i ? { ...r, seconds } : r)));
  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= draft.rows.length) return;
    const rows = [...draft.rows];
    const [m] = rows.splice(from, 1);
    rows.splice(to, 0, m);
    setRows(rows);
  };
  const addAll = () => setRows([...draft.rows, ...free.map((c) => ({ key: c.key, seconds: draft.rows[0]?.seconds ?? DEFAULT_SECONDS }))]);

  return (
    <Panel
      title={<>Tab hiển thị trên TV · {draft.rows.length}/{cats.length}</>}
      aside={
        <div className="flex flex-wrap items-center gap-2">
          {others.length > 0 && (
            <select className="h-8 max-w-[12rem] border border-neutral-300 bg-paper px-2 text-xs" value="" aria-label="Sao chép cấu hình từ màn hình khác"
              onChange={(e) => { const o = others.find((x) => x.s._id === e.target.value); if (o) onChange({ ...draft, mode: o.d.mode, rows: o.d.rows.map((r) => ({ ...r })) }); }}>
              <option value="">Sao chép từ TV khác…</option>
              {others.map((o) => <option key={o.s._id} value={o.s._id}>{o.d.name || o.s.deviceId}</option>)}
            </select>
          )}
          {draft.rows.length > 0 && <button type="button" className="text-xs font-semibold text-red-700 underline underline-offset-2 hover:text-red-900" onClick={() => setRows([])}>Gỡ hết</button>}
        </div>
      }>
      {auto && draft.rows.length > 1 && (
        <div className="mb-3">
          <LoopStrip rows={draft.rows} label={label} />
        </div>
      )}

      {draft.rows.length === 0 ? (
        <p className="border border-dashed border-red-300 bg-red-50 px-3 py-6 text-center text-sm text-red-800">Chưa có tab nào — bấm một tab bên dưới để thêm vào TV.</p>
      ) : (
        <ol className="border border-rule">
          {draft.rows.map((r, i) => {
            const c = catBy.get(r.key);
            return (
              <li key={r.key}
                onDragOver={(e) => { if (dragIdx !== null) { e.preventDefault(); setOverIdx(i); } }}
                onDrop={(e) => { if (dragIdx === null) return; e.preventDefault(); move(dragIdx, i); setDragIdx(null); setOverIdx(null); }}
                className={`group flex items-center gap-2.5 border-b border-rule px-2.5 py-1.5 transition-colors last:border-b-0 hover:bg-[var(--page)]/60 ${overIdx === i && dragIdx !== null && dragIdx !== i ? "bg-[var(--page)] ring-2 ring-inset ring-ink" : ""} ${dragIdx === i ? "opacity-40" : ""} ${isBoard(r.key) ? BOARD_STYLE[r.key].row : ""}`}>
                <span draggable onDragStart={(e) => { setDragIdx(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); }} onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}
                  className="flex h-8 w-5 shrink-0 cursor-grab select-none items-center justify-center text-[var(--muted)] active:cursor-grabbing" title="Kéo để đổi thứ tự" aria-hidden>⋮⋮</span>
                <span className="flex h-6 w-6 shrink-0 items-center justify-center border border-ink font-mono text-[11px] font-bold">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-sm font-semibold">
                  {label(r.key)}
                  {isBoard(r.key) && <span className={`ml-2 rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${BOARD_STYLE[r.key].box}`}>Bảng riêng</span>}
                  {c && !c.active && <span className="ml-2 border border-neutral-400 px-1 font-mono text-[10px] font-normal uppercase text-[var(--muted)]" title="Danh mục đang ẩn nên chưa hiện trên TV">ẩn</span>}
                </span>
                {auto && (
                  <span className="flex shrink-0 items-center gap-1 font-mono text-xs text-[var(--muted)]">
                    <Seconds compact value={r.seconds} onChange={(n) => setSec(i, n)} label={`Số giây tab ${label(r.key)}`} />s
                  </span>
                )}
                <span className="flex shrink-0 gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
                  <button type="button" className="h-8 w-7 text-xs hover:bg-neutral-200 disabled:opacity-30" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label="Đưa lên" title="Đưa lên">↑</button>
                  <button type="button" className="h-8 w-7 text-xs hover:bg-neutral-200 disabled:opacity-30" disabled={i === draft.rows.length - 1} onClick={() => move(i, i + 1)} aria-label="Đưa xuống" title="Đưa xuống">↓</button>
                </span>
                <button type="button" className="h-8 w-8 shrink-0 text-base text-[var(--muted)] hover:bg-red-50 hover:text-red-700" onClick={() => setRows(draft.rows.filter((_, k) => k !== i))} aria-label={`Bỏ tab ${label(r.key)}`} title="Bỏ tab này khỏi TV">×</button>
              </li>
            );
          })}
        </ol>
      )}

      {free.length > 0 && (
        <div className="mt-4">
          <div className="flex items-baseline justify-between gap-2">
            <p className={eyebrow}>Chưa hiện trên TV · bấm để thêm</p>
            {free.length > 1 && <button type="button" className="text-xs font-semibold underline underline-offset-2 hover:text-[var(--brand-dark)]" onClick={addAll}>Thêm tất cả</button>}
          </div>
          {free.some((c) => isBoard(c.key)) && (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {free.filter((c) => isBoard(c.key)).map((c) => (
                <button key={c.key} type="button" onClick={() => setRows([...draft.rows, { key: c.key, seconds: Math.max(draft.rows[0]?.seconds ?? 0, c.key === "hoa-giai-vien" ? 60 : 40) }])}
                  className={`flex items-center gap-3 rounded-lg border-2 px-4 py-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md motion-reduce:transform-none ${BOARD_STYLE[c.key].box}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[10px] font-bold uppercase tracking-wider opacity-80">Bảng riêng{c.active ? "" : " · đang ẩn"}</span>
                    <span className="block text-sm font-bold">{c.label}</span>
                  </span>
                  <span className="text-sm font-bold">+ Thêm</span>
                </button>
              ))}
            </div>
          )}
          <div className="mt-2 flex flex-wrap gap-1.5">
            {free.filter((c) => !isBoard(c.key)).map((c) => (
              <button key={c.key} type="button" className={`${btn} h-8 text-xs ${c.active ? "" : "border-dashed text-[var(--muted)]"}`} onClick={() => setRows([...draft.rows, { key: c.key, seconds: draft.rows[0]?.seconds ?? DEFAULT_SECONDS }])} title={c.active ? undefined : "Danh mục đang ẩn — chọn cũng chưa hiện trên TV"}>+ {c.label}</button>
            ))}
          </div>
        </div>
      )}
    </Panel>
  );
}

export default function ScreensPage() {
  const { key: adminKey } = useAdminKey();
  const { toast, confirm } = useDialog();
  const [screens, setScreens] = useState<Screen[]>([]);
  const [cats, setCats] = useState<Cat[]>([]);
  const [serverNow, setServerNow] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [sel, setSel] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [rightTab, setRightTab] = useState<"tabs" | "slides">("tabs");

  const call = useCallback(
    async (method: string, url: string, body?: unknown) => {
      const r = await fetch(url, { method, headers: { "x-admin-key": adminKey, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, cache: "no-store" });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Có lỗi xảy ra.");
      return d;
    },
    [adminKey],
  );

  const load = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([call("GET", "/api/admin/bulletin/screens"), call("GET", "/api/admin/bulletin/categories")]);
      setScreens(s.items || []);
      setServerNow(s.serverNow || Date.now());
      setCats((c.items || []).map((x: Cat) => ({ key: x.key, label: x.label, active: x.active })));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [call]);

  // Cập nhật định kỳ để thấy TV nào đang chạy / vừa mở; bản nháp đang sửa được giữ riêng nên không bị ghi đè
  useEffect(() => {
    if (!adminKey) return;
    load();
    const t = setInterval(load, POLL_MS);
    return () => clearInterval(t);
  }, [adminKey, load]);

  const saved = useMemo(() => new Map(screens.map((s) => [s._id, toDraft(s, cats)])), [screens, cats]);
  const draftOf = (id: string) => drafts[id] ?? saved.get(id)!;
  const isDirty = (id: string) => !!drafts[id] && JSON.stringify(drafts[id]) !== JSON.stringify(saved.get(id));
  const dirtyAny = screens.some((s) => isDirty(s._id));
  const cur = screens.find((s) => s._id === sel) ?? screens[0] ?? null;
  const onlineCount = screens.filter((s) => isOnline(s, serverNow)).length;
  const dropDraft = (id: string) => setDrafts((p) => { const n = { ...p }; delete n[id]; return n; });

  useEffect(() => {
    if (!dirtyAny) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirtyAny]);

  async function save(s: Screen) {
    const d = draftOf(s._id);
    if (!d.rows.length && d.slideMode !== "only") return toast.error("Chọn ít nhất 1 tab cho màn hình này.");
    if (d.slideMode !== "off" && !d.slides.some((x) => x.active)) return toast.error("Đã bật trình chiếu nhưng chưa có hình nào đang hiện. Hãy thêm hình hoặc chọn “Tắt”.");
    setSaving(true);
    try {
      await call("PATCH", "/api/admin/bulletin/screens", { id: s._id, name: d.name.trim(), mode: d.mode, tabs: d.rows.map((r) => ({ categoryKey: r.key, seconds: clampS(r.seconds) })), slideMode: d.slideMode, slideFit: d.slideFit, slides: d.slides });
      dropDraft(s._id);
      await load();
      toast.success("Đã lưu. TV sẽ tự cập nhật trong vài giây.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  // Ctrl/⌘ + S để lưu nhanh
  const saveRef = useRef<() => void>(() => {});
  saveRef.current = () => { if (cur && isDirty(cur._id) && !saving) save(cur); };
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); saveRef.current(); } };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  async function identify(s: Screen) {
    try {
      await call("PATCH", "/api/admin/bulletin/screens", { id: s._id, identify: true });
      toast.success("Đã gửi — TV sẽ hiện to tên của nó trong vài giây.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function remove(s: Screen) {
    if (!(await confirm({ title: `Xóa màn hình “${draftOf(s._id).name || s.deviceId}”?`, message: "Nếu TV này vẫn đang mở trang Bản tin, nó sẽ tự đăng ký lại như một màn hình mới (chưa đặt tên).", tone: "danger", confirmText: "Xóa màn hình" }))) return;
    try {
      await call("DELETE", "/api/admin/bulletin/screens", { id: s._id });
      dropDraft(s._id);
      setSel("");
      await load();
      toast.success("Đã xóa màn hình.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function copySlides(s: Screen) {
    const d = draftOf(s._id);
    const others = screens.filter((x) => x._id !== s._id);
    if (!others.length || !d.slides.length) return;
    if (!(await confirm({ title: `Dùng hình nền này cho ${others.length} TV khác?`, message: "Cách chiếu, cách vừa khung và danh sách hình của TV khác sẽ được thay bằng của màn hình này (các cài đặt khác của TV đó giữ nguyên). Lưu ngay, không cần bấm Lưu cấu hình.", confirmText: "Áp dụng cho tất cả" }))) return;
    try {
      await Promise.all(others.map((x) => call("PATCH", "/api/admin/bulletin/screens", { id: x._id, slideMode: d.slideMode, slideFit: d.slideFit, slides: d.slides })));
      others.forEach((x) => dropDraft(x._id));
      await load();
      toast.success(`Đã áp dụng cho ${others.length} TV khác.`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function create() {
    const name = newName.trim();
    if (!name) return;
    setCreating(true);
    try {
      const d = await call("POST", "/api/admin/bulletin/screens", { name });
      setNewName("");
      setAdding(false);
      await load();
      if (d.item?._id) setSel(d.item._id);
      toast.success("Đã tạo. Mở link riêng của màn hình này trên TV để nó nhận cấu hình.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCreating(false);
    }
  }

  const curDraft = cur ? draftOf(cur._id) : null;
  const curDirty = cur ? isDirty(cur._id) : false;
  const [slim, setSlim] = useState(false);

  return (
    <main className="w-full rounded-2xl bg-neutral-50 p-4">
      <style>{`@keyframes mh-in{from{opacity:0;transform:translateY(8px)}} .mh-in{animation:mh-in .35s cubic-bezier(.22,1,.36,1) backwards} @media (prefers-reduced-motion:reduce){.mh-in{animation:none}}`}</style>
      {/* Tiêu đề trang đã hiện ở thanh trên cùng của khu quản trị nên không lặp lại ở đây */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {screens.length > 0 && <span className="inline-flex items-center gap-1.5 font-semibold"><span className={`h-2 w-2 rounded-full ${onlineCount ? "animate-pulse bg-green-600" : "bg-neutral-400"}`} />{onlineCount}/{screens.length} TV đang chạy</span>}
          <Link href="/ban-tin" target="_blank" className="font-semibold underline underline-offset-2 hover:text-accent">Xem trang bản tin ↗</Link>
        </div>
      </div>

      {error && <p role="alert" className="mt-4 border border-red-300 bg-red-50 p-3.5 text-sm text-red-800">{error}</p>}

      {loading ? (
        <div className="mt-5 space-y-4" aria-busy="true"><div className="h-14 animate-pulse bg-[var(--page)]" /><div className="grid gap-4 lg:grid-cols-[21rem_1fr]"><div className="h-96 animate-pulse bg-[var(--page)]" /><div className="h-96 animate-pulse bg-[var(--page)]" /></div></div>
      ) : (
        <>
          {/* ---------- Chọn màn hình ---------- */}
          <div className={`mt-4 grid items-start gap-4 transition-[grid-template-columns] duration-300 ease-out motion-reduce:transition-none ${slim ? "lg:grid-cols-[4rem_minmax(0,1fr)]" : "lg:grid-cols-[15rem_minmax(0,1fr)]"}`}>
          <div className="flex flex-col gap-2" role="tablist" aria-label="Danh sách màn hình">
            <button type="button" className={`${btn} rounded-lg`} aria-expanded={!slim} onClick={() => { setSlim(!slim); setAdding(false); }}>{slim ? "»" : "« Thu gọn"}</button>
            {screens.map((s) => {
              const d = draftOf(s._id);
              const on = isOnline(s, serverNow);
              const active = cur?._id === s._id;
              return (
                <button key={s._id} type="button" role="tab" aria-selected={active} onClick={() => setSel(s._id)} title={d.name || "Chưa đặt tên"} aria-label={d.name || "Chưa đặt tên"}
                  className={`flex min-h-[3.25rem] min-w-0 items-center gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${active ? "border-ink bg-ink text-paper" : "border-neutral-200 bg-white hover:border-ink"}`}>
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${on ? "bg-green-500" : "bg-neutral-400"}`} title={on ? "Đang chạy" : "Ngoại tuyến"} />
                  <span className={`min-w-0 flex-1 ${slim ? "lg:hidden" : ""}`}>
                    <span className={`block truncate text-sm font-semibold ${d.name ? "" : "italic opacity-70"}`}>{d.name || "Chưa đặt tên"}</span>
                    <span className="block truncate font-mono text-[10px] opacity-70">{d.slideMode === "only" ? "Chỉ trình chiếu" : d.mode === "auto" ? "Tự chuyển" : "Đứng yên"} · {d.rows.length} tab{d.slideMode === "mix" ? " + hình nền" : ""}</span>
                  </span>
                  {isDirty(s._id) && <span className="text-xs text-red-500" title="Chưa lưu" aria-label="Chưa lưu">●</span>}
                </button>
              );
            })}
            {adding ? (
              <div className="flex flex-col gap-1.5">
                <input autoFocus className={`${field} h-auto min-w-0 flex-1`} value={newName} maxLength={60} placeholder="Tên TV mới, VD: TV phòng chờ" aria-label="Tên màn hình mới" onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !creating) create(); if (e.key === "Escape") { setAdding(false); setNewName(""); } }} />
                <button type="button" className="inline-flex h-auto items-center justify-center bg-ink px-4 text-sm font-semibold text-paper transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40" onClick={create} disabled={creating || !newName.trim()}>{creating ? "Đang tạo…" : "Tạo"}</button>
                <button type="button" className={`${btn} h-auto`} onClick={() => { setAdding(false); setNewName(""); }}>Hủy</button>
              </div>
            ) : (
              <button type="button" className={`${btn} h-auto min-h-[3rem] rounded-lg border-dashed`} onClick={() => setAdding(true)} title="Thêm màn hình">{slim ? "+" : "+ Thêm màn hình"}</button>
            )}
          </div>

          {/* ---------- Chỉnh màn hình đang chọn ---------- */}
          {cur && curDraft ? (
            <div key={cur._id} className="mh-in min-w-0">
              <div className="space-y-4">
                <Settings s={cur} draft={curDraft} online={isOnline(cur, serverNow)} nowMs={serverNow}
                  onChange={(d) => setDrafts((p) => ({ ...p, [cur._id]: d }))} onIdentify={() => identify(cur)} onDelete={() => remove(cur)} />
                <div className="min-w-0">
                                    {/* Cột phải có 2 thẻ: nội dung bản tin (các tab) và hình nền trình chiếu — gọn hơn xếp chồng cả hai */}
                  <div className="mb-2 flex gap-1" role="tablist" aria-label="Nội dung hiển thị trên TV">
                    {([["tabs", `Tab bản tin · ${curDraft.rows.length}`, ""], ["slides", `Hình nền trình chiếu · ${curDraft.slides.filter((x) => x.active).length}`, curDraft.slideMode === "off" ? "" : SLIDE_MODE_LABEL[curDraft.slideMode]]] as [typeof rightTab, string, string][]).map(([k, l, st]) => (
                      <button key={k} type="button" role="tab" aria-selected={rightTab === k} onClick={() => setRightTab(k)}
                        className={`flex h-10 items-center gap-2 border px-4 text-sm font-semibold transition-colors ${rightTab === k ? "border-ink bg-ink text-paper" : "border-neutral-300 bg-paper hover:bg-[var(--page)]"}`}>
                        {l}
                        {st && <span className={`px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${rightTab === k ? "bg-paper text-ink" : "bg-ink text-paper"}`}>{st}</span>}
                      </button>
                    ))}
                  </div>
                  <div key={rightTab} className="mh-in">
                  {rightTab === "tabs" ? (
                    <TabsPanel cats={cats} draft={curDraft} others={screens.filter((x) => x._id !== cur._id).map((x) => ({ s: x, d: draftOf(x._id) }))}
                      onChange={(d) => setDrafts((p) => ({ ...p, [cur._id]: d }))} />
                  ) : (
                    <SlidesPanel draft={curDraft} adminKey={adminKey} online={isOnline(cur, serverNow)} otherCount={screens.length - 1}
                      onChange={(d) => setDrafts((p) => ({ ...p, [cur._id]: d }))} onCopyAll={() => copySlides(cur)} />
                  )}
                  </div>
                </div>
              </div>

              {/* Thanh lưu dính đáy: luôn thấy dù danh sách dài */}
              <div className="sticky bottom-3 z-10 mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-3 shadow-lg">
                <button type="button" className={btnPrimary} disabled={!curDirty || saving || (curDraft.rows.length === 0 && curDraft.slideMode !== "only")} onClick={() => save(cur)}>{saving ? "Đang lưu…" : "Lưu cấu hình"}</button>
                {curDirty && <button type="button" className={`${btn} h-10`} onClick={() => dropDraft(cur._id)} disabled={saving}>Hoàn tác</button>}
                <span className="text-sm">Đang chỉnh: <b>{curDraft.name || "TV chưa đặt tên"}</b></span>
                <span className="ml-auto text-xs text-[var(--muted)]">
                  {curDraft.rows.length === 0 && curDraft.slideMode !== "only" ? <b className="text-red-700">Chọn ít nhất 1 tab</b> : curDirty ? <b className="text-red-700">● Có thay đổi chưa lưu · Ctrl+S</b> : "Đã lưu — TV tự nhận thay đổi trong vài giây"}
                </span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-neutral-400 bg-white px-6 py-16 text-center">
              <p className="font-serif text-lg font-black">Chưa có màn hình nào</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--muted)]">Mở <b className="text-ink">/ban-tin</b> trên TV, vài giây sau nó sẽ tự hiện ở đây. Hoặc bấm “+ Thêm màn hình” để tạo trước một màn hình có tên.</p>
            </div>
          )}
          </div>
        </>
      )}
    </main>
  );
}