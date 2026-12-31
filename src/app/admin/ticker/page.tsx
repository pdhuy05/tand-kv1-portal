"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useAdminKey } from "../AdminShell";
import { useDialog } from "../AdminDialog";

type Item = { _id: string; text: string; href: string; order: number; active: boolean };
type Filter = "all" | "on" | "off" | "link";

const btnPrimary =
  "inline-flex min-h-[40px] items-center gap-2 bg-[var(--brand)] px-4 text-sm font-semibold text-white transition-all hover:bg-[var(--brand-dark)] active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40";
const btnGhost = "inline-flex min-h-[40px] items-center gap-2 border border-[var(--line)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--page)]";
const input = "h-10 w-full border border-[var(--line)] bg-paper px-3 text-sm transition-colors focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20";
const labelCls = "block text-sm font-semibold text-[var(--ink)]";
const iconBtn = "tk-ic flex h-8 w-8 items-center justify-center text-[var(--muted)] transition-colors hover:bg-[var(--page)] hover:text-[var(--ink)] disabled:opacity-30";

const Svg = ({ d, className = "h-4 w-4", sw = 1.8 }: { d: string; className?: string; sw?: number }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={sw} className={className} aria-hidden>
    <path d={d} strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const D = {
  plus: "M10 4.5v11M4.5 10h11",
  pencil: "M13.5 3.5 16.5 6.5 7 16H4v-3l9.5-9.5Z",
  trash: "M4.5 6h11M8 6V4.5h4V6M6 6l.6 10a1 1 0 0 0 1 .95h4.8a1 1 0 0 0 1-.95L14 6",
  up: "M10 15V5M5 9l5-5 5 5",
  link: "M8.5 11.5a3 3 0 0 0 4.2 0l2.8-2.8a3 3 0 0 0-4.2-4.2l-.9.9M11.5 8.5a3 3 0 0 0-4.2 0l-2.8 2.8a3 3 0 0 0 4.2 4.2l.9-.9",
  play: "M7 4.5v11l8.5-5.5L7 4.5Z",
  pause: "M7 4.5v11M13 4.5v11",
  search: "M9 15.5a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM14 14l3.5 3.5",
  close: "M5 5l10 10M15 5 5 15",
};

const CSS = `
@keyframes tkRun { from { transform: translateX(0); } to { transform: translateX(-50%); } }
@keyframes tkIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@keyframes tkFlash { 0% { background: color-mix(in srgb, var(--brand) 16%, transparent); } 100% { background: transparent; } }
@keyframes tkPulse { 0%,100% { opacity: 1; } 50% { opacity: .35; } }
.tk-run { display: flex; width: max-content; animation: tkRun var(--tk-dur, 30s) linear infinite; }
.tk-run.paused, .tk-bar:hover .tk-run { animation-play-state: paused; }
.tk-bar::before, .tk-bar::after { content: ""; position: absolute; top: 0; bottom: 0; width: 28px; z-index: 2; pointer-events: none; }
.tk-bar::before { left: 0; background: linear-gradient(90deg, var(--tk-bg), transparent); }
.tk-bar::after { right: 0; background: linear-gradient(270deg, var(--tk-bg), transparent); }
.tk-row { animation: tkIn .28s ease-out both; }
.tk-row.flash { animation: tkIn .28s ease-out both, tkFlash 1.1s ease-out; }
.tk-live { animation: tkPulse 1.6s ease-in-out infinite; }
.tk-sw { position: relative; width: 38px; height: 22px; flex-shrink: 0; background: #c9c9c3; transition: background .2s; cursor: pointer; }
.tk-sw::after { content: ""; position: absolute; top: 3px; left: 3px; width: 16px; height: 16px; background: #fff; transition: transform .2s cubic-bezier(.3,.8,.3,1); }
.tk-sw[aria-checked="true"] { background: #15803d; }
.tk-sw[aria-checked="true"]::after { transform: translateX(16px); }
.tk-sw:disabled { opacity: .5; cursor: progress; }
.tk-row .tk-act { opacity: .0; transition: opacity .15s; }
.tk-row:hover .tk-act, .tk-row:focus-within .tk-act { opacity: 1; }
@media (hover: none) { .tk-row .tk-act { opacity: 1; } }
@media (prefers-reduced-motion: reduce) {
  .tk-run { animation: none; overflow-x: auto; }
  .tk-row, .tk-row.flash, .tk-live { animation: none; }
}
`;

/** Dải chạy xem trước: giống ngoài trang, có nút dừng/chạy. */
function Marquee({ items, paused }: { items: { id: string; text: string; href?: string; draft?: boolean }[]; paused: boolean }) {
  const chars = items.reduce((n, i) => n + i.text.length + 8, 0);
  const dur = Math.max(14, Math.round(chars * 0.32));
  const row = (suffix: string) =>
    items.map((it) => (
      <span key={it.id + suffix} className="flex shrink-0 items-center whitespace-nowrap px-6 font-mono text-xs uppercase tracking-widest">
        <span className={`mr-3 inline-block h-1.5 w-1.5 ${it.draft ? "tk-live bg-emerald-400" : "bg-accent"}`} />
        <span className={it.href ? "underline decoration-accent decoration-2 underline-offset-4" : ""}>
          {it.text}
          {it.href && <span className="ml-1.5 text-accent">→</span>}
        </span>
      </span>
    ));
  if (items.length === 0) return <span className="px-6 font-mono text-xs uppercase tracking-widest text-neutral-400">Chưa có mục nào đang hiện</span>;
  return (
    <div className={`tk-run ${paused ? "paused" : ""}`} style={{ ["--tk-dur" as string]: `${dur}s` }}>
      <div className="flex">{row("a")}</div>
      <div className="flex" aria-hidden>{row("b")}</div>
    </div>
  );
}

/** Form dùng chung cho thêm / sửa, có xem trước ngay khi gõ. */
function Editor({
  title, text, href, setText, setHref, onSubmit, onCancel, submitLabel, busy, idp,
}: {
  title: string; text: string; href: string; setText: (v: string) => void; setHref: (v: string) => void;
  onSubmit: () => void; onCancel: () => void; submitLabel: string; busy: boolean; idp: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const add = (tok: string) => {
    const el = ref.current;
    const s = el?.selectionStart ?? text.length, e = el?.selectionEnd ?? text.length;
    const next = (text.slice(0, s) + tok + text.slice(e)).slice(0, 300);
    setText(next);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(s + tok.length, s + tok.length); });
  };
  const hrefOk = !href.trim() || /^(\/|https?:\/\/)/i.test(href.trim());
  return (
    <form onSubmit={(e) => { e.preventDefault(); onSubmit(); }} className="tk-row space-y-4 border-b border-[var(--line)] bg-[var(--page)]/60 px-4 py-4 sm:px-5">
      <div className="flex items-center justify-between">
        <p className="font-serif text-lg font-black">{title}</p>
        <button type="button" onClick={onCancel} aria-label="Đóng" className={iconBtn}><Svg d={D.close} /></button>
      </div>
      <div>
        <div className="flex items-end justify-between gap-2">
          <label htmlFor={`${idp}-text`} className={labelCls}>Nội dung hiển thị</label>
          <span className={`font-mono text-[11px] ${text.length > 270 ? "text-red-600" : "text-[var(--muted)]"}`}>{text.length}/300</span>
        </div>
        <input id={`${idp}-text`} ref={ref} value={text} onChange={(e) => setText(e.target.value)} maxLength={300} required autoFocus placeholder="Vd: Thông báo lịch tiếp công dân tháng 10" className={`${input} mt-1.5`} />
        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)]">
          <span>Chèn số liệu tự cập nhật:</span>
          {[["{tu_ngay}", "từ ngày"], ["{den_ngay}", "đến ngày"], ["{cap_nhat}", "cập nhật"]].map(([tok, lb]) => (
            <button key={tok} type="button" onClick={() => add(tok)} title={tok} className="border border-[var(--line)] bg-paper px-2 py-0.5 font-mono text-[11px] text-[var(--ink)] transition-colors hover:border-[var(--brand)] hover:text-[var(--brand)]">
              + {lb}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label htmlFor={`${idp}-href`} className={labelCls}>Link khi bấm <span className="font-normal text-[var(--muted)]">(không bắt buộc)</span></label>
        <input id={`${idp}-href`} value={href} onChange={(e) => setHref(e.target.value)} placeholder="/gioi-thieu hoặc https://..." className={`${input} mt-1.5 font-mono ${hrefOk ? "" : "!border-red-400"}`} inputMode="url" />
        <p className={`mt-1 text-xs ${hrefOk ? "text-[var(--muted)]" : "text-red-600"}`}>
          {hrefOk ? "Để trống thì chỉ để đọc. Trong trang web gõ /gioi-thieu, trang ngoài dán đủ https://…" : "Link cần bắt đầu bằng / hoặc https://"}
        </p>
      </div>
      <div className="overflow-hidden bg-ink text-paper">
        <div className="flex items-center">
          <span className="shrink-0 bg-accent px-3 py-1.5 font-mono text-[10px] uppercase tracking-widest">Xem nhanh</span>
          <span className="truncate px-4 font-mono text-xs uppercase tracking-widest">{text || "…"}{href.trim() && hrefOk && <span className="ml-1.5 text-accent">→</span>}</span>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={busy || !text.trim() || !hrefOk}>{submitLabel}</button>
        <button type="button" onClick={onCancel} className={btnGhost}>Hủy</button>
      </div>
    </form>
  );
}

export default function TickerAdminPage() {
  const { key } = useAdminKey();
  const { confirm, toast } = useDialog();
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [paused, setPaused] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [flashId, setFlashId] = useState<string | null>(null);

  const [adding, setAdding] = useState(false);
  const [newText, setNewText] = useState("");
  const [newHref, setNewHref] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editHref, setEditHref] = useState("");

  async function api(method: "POST" | "PATCH" | "DELETE", body: unknown, fallback: string) {
    const r = await fetch("/api/admin/ticker", { method, headers: { "x-admin-key": key, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || fallback);
    return d;
  }

  async function load(initial = false) {
    if (initial) setLoading(true);
    try {
      const r = await fetch("/api/admin/ticker", { headers: { "x-admin-key": key } });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Không tải được bản tin.");
      setItems(d.items);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (initial) setLoading(false);
    }
  }
  useEffect(() => {
    if (key) load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  async function run(id: string | null, fn: () => Promise<unknown>, okMsg?: string) {
    setBusyId(id);
    setError("");
    try {
      await fn();
      await load();
      if (okMsg) toast.success(okMsg);
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function create() {
    setCreating(true);
    if (await run(null, () => api("POST", { text: newText, href: newHref }, "Không thêm được."), "Đã thêm mục vào bản tin.")) {
      setAdding(false);
      setNewText("");
      setNewHref("");
    }
    setCreating(false);
  }

  const startEdit = (it: Item) => { setAdding(false); setEditingId(it._id); setEditText(it.text); setEditHref(it.href || ""); };
  const saveEdit = async (id: string) => { if (await run(id, () => api("PATCH", { id, text: editText, href: editHref }, "Không lưu được."), "Đã lưu thay đổi.")) setEditingId(null); };
  const toggle = (it: Item) => run(it._id, () => api("PATCH", { id: it._id, active: !it.active }, "Không cập nhật được."), it.active ? "Đã ẩn mục khỏi bản tin." : "Đã hiển thị mục trên bản tin.");
  const remove = async (it: Item) => {
    const ok = await confirm({ title: "Xóa mục khỏi bản tin?", message: `"${it.text}"`, tone: "danger", confirmText: "Xóa mục" });
    if (ok) run(it._id, () => api("DELETE", { id: it._id }, "Không xóa được."), "Đã xóa mục khỏi bản tin.");
  };

  async function move(id: string, dir: -1 | 1) {
    const i = items.findIndex((x) => x._id === id);
    const a = items[i], b = items[i + dir];
    if (!a || !b) return;
    let aOrder = b.order;
    if (aOrder === a.order) aOrder += dir;
    const ok = await run(a._id, () => Promise.all([api("PATCH", { id: a._id, order: aOrder }, "Không đổi được thứ tự."), api("PATCH", { id: b._id, order: a.order }, "Không đổi được thứ tự.")]));
    if (ok) { setFlashId(a._id); setTimeout(() => setFlashId(null), 1200); }
  }

  const shown = items.filter((i) => i.active);
  const nLink = items.filter((i) => i.href).length;
  const counts: Record<Filter, number> = { all: items.length, on: shown.length, off: items.length - shown.length, link: nLink };
  const filtering = filter !== "all" || q.trim() !== "";
  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((i) => (filter === "on" ? i.active : filter === "off" ? !i.active : filter === "link" ? !!i.href : true) && (!s || i.text.toLowerCase().includes(s) || (i.href || "").toLowerCase().includes(s)));
  }, [items, filter, q]);

  const marqueeItems = shown.map((i) => ({ id: i._id, text: i.text, href: i.href }));
  const draftText = adding ? newText.trim() : editingId ? editText.trim() : "";
  const draftHref = adding ? newHref.trim() : editingId ? editHref.trim() : "";

  const tabs: [Filter, string][] = [["all", "Tất cả"], ["on", "Đang hiện"], ["off", "Đã ẩn"], ["link", "Có link"]];

  return (
    <main className="max-w-4xl">
      <style>{CSS}</style>

      {error && <p role="alert" className="mt-4 border border-red-300 bg-red-50 p-3.5 text-sm text-red-800">{error}</p>}

      {/* Xem trước đúng như ngoài trang, chạy thật */}
      <div className="mt-5" aria-label="Xem trước">
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
            <span className="tk-live inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" /> Xem trước trực tiếp · {shown.length} mục đang hiện
          </p>
          <button type="button" onClick={() => setPaused((p) => !p)} className="inline-flex items-center gap-1.5 border border-[var(--line)] px-2.5 py-1 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--page)]">
            <Svg d={paused ? D.play : D.pause} className="h-3.5 w-3.5" sw={2} /> {paused ? "Chạy" : "Dừng"}
          </button>
        </div>
        <div className="tk-bar relative flex overflow-hidden bg-ink text-paper shadow-[0_2px_0_0_var(--accent,#cc0000)]" style={{ ["--tk-bg" as string]: "#111111" }}>
          <span className="relative z-10 shrink-0 bg-accent px-4 py-2.5 font-mono text-xs uppercase tracking-widest">Bản tin</span>
          <div className="relative min-w-0 flex-1 overflow-hidden py-2.5">
            <Marquee items={marqueeItems} paused={paused} />
          </div>
        </div>
        {draftText && (
          <p className="mt-1.5 text-xs text-[var(--muted)]">
            <span className="tk-live mr-1 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Đang soạn: <span className="font-mono text-[var(--ink)]">{draftText}</span>{draftHref && " · có link"} <span className="opacity-70">(chỉ hiện ngoài trang sau khi bấm lưu)</span>
          </p>
        )}
      </div>

      <section className="mt-5 border border-[var(--line)] bg-paper" aria-label="Danh sách bản tin">
        {/* Thanh công cụ */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-[var(--line)] px-4 py-3 sm:px-5">
          <div className="flex flex-wrap gap-1" role="tablist" aria-label="Lọc">
            {tabs.map(([k, lb]) => (
              <button key={k} role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold transition-colors ${filter === k ? "bg-ink text-paper" : "text-[var(--muted)] hover:bg-[var(--page)] hover:text-[var(--ink)]"}`}>
                {lb}<span className={`font-mono text-[10px] ${filter === k ? "opacity-80" : "opacity-60"}`}>{counts[k]}</span>
              </button>
            ))}
          </div>
          <div className="relative ml-auto min-w-[150px] flex-1 sm:max-w-[220px] sm:flex-none">
            <Svg d={D.search} className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--muted)]" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm bản tin…" aria-label="Tìm bản tin" className="h-8 w-full border border-[var(--line)] bg-paper pl-8 pr-2 text-xs focus:border-[var(--brand)] focus:outline-none" />
          </div>
          {!adding && (
            <button type="button" onClick={() => { setEditingId(null); setAdding(true); }} className={`${btnPrimary} !min-h-[34px] !px-3`}>
              <Svg d={D.plus} sw={2} /> Thêm
            </button>
          )}
        </div>

        {adding && (
          <Editor idp="new" title="Bản tin mới" text={newText} href={newHref} setText={setNewText} setHref={setNewHref}
            onSubmit={create} onCancel={() => { setAdding(false); setNewText(""); setNewHref(""); }} submitLabel="Thêm bản tin" busy={creating} />
        )}

        {loading ? (
          <div className="space-y-px p-1" aria-busy>
            {[0, 1, 2].map((n) => <div key={n} className="tk-live h-12 bg-[var(--page)]" style={{ animationDelay: `${n * 150}ms` }} />)}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {list.map((it) => {
              const idx = items.findIndex((x) => x._id === it._id);
              const busy = busyId === it._id;
              if (editingId === it._id) {
                return (
                  <li key={it._id}>
                    <Editor idp="edit" title="Sửa bản tin" text={editText} href={editHref} setText={setEditText} setHref={setEditHref}
                      onSubmit={() => saveEdit(it._id)} onCancel={() => setEditingId(null)} submitLabel="Lưu thay đổi" busy={busy} />
                  </li>
                );
              }
              return (
                <li key={it._id} className={`tk-row group flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-[var(--page)]/60 sm:px-5 ${flashId === it._id ? "flash" : ""}`}>
                  <span className="w-5 shrink-0 text-center font-mono text-[11px] text-[var(--muted)]">{idx + 1}</span>
                  <div className={`min-w-0 flex-1 transition-opacity ${it.active ? "" : "opacity-50"}`}>
                    <p className="break-words text-sm font-medium leading-snug text-[var(--ink)]">{it.text}</p>
                    {it.href && (
                      <p className="mt-0.5 flex items-center gap-1 truncate font-mono text-[11px] text-[var(--brand)]"><Svg d={D.link} className="h-3 w-3 shrink-0" />{it.href}</p>
                    )}
                  </div>
                  <div className="tk-act hidden shrink-0 items-center sm:flex">
                    <button disabled={filtering || idx === 0 || busyId !== null} onClick={() => move(it._id, -1)} aria-label="Đưa lên" title={filtering ? "Bỏ lọc để đổi thứ tự" : "Đưa lên"} className={iconBtn}><Svg d={D.up} sw={2} /></button>
                    <button disabled={filtering || idx === items.length - 1 || busyId !== null} onClick={() => move(it._id, 1)} aria-label="Đưa xuống" title={filtering ? "Bỏ lọc để đổi thứ tự" : "Đưa xuống"} className={`${iconBtn} rotate-180`}><Svg d={D.up} sw={2} /></button>
                  </div>
                  <div className="tk-act flex shrink-0 items-center">
                    <button onClick={() => startEdit(it)} disabled={busy} aria-label="Sửa" title="Sửa" className={iconBtn}><Svg d={D.pencil} /></button>
                    <button onClick={() => remove(it)} disabled={busy} aria-label="Xóa" title="Xóa" className={`${iconBtn} hover:!bg-red-50 hover:!text-red-600`}><Svg d={D.trash} /></button>
                  </div>
                  <button role="switch" aria-checked={it.active} aria-label={it.active ? "Đang hiện, bấm để ẩn" : "Đang ẩn, bấm để hiện"} title={it.active ? "Đang hiện" : "Đang ẩn"} disabled={busy} onClick={() => toggle(it)} className="tk-sw" />
                </li>
              );
            })}
            {list.length === 0 && (
              <li className="px-5 py-10 text-center text-sm text-[var(--muted)]">
                {items.length === 0 ? "Chưa có bản tin nào. Bấm “Thêm” để tạo." : "Không có mục nào khớp bộ lọc."}
                {filtering && items.length > 0 && <button onClick={() => { setFilter("all"); setQ(""); }} className="ml-2 font-semibold text-[var(--brand)] underline">Bỏ lọc</button>}
              </li>
            )}
          </ul>
        )}
      </section>
    </main>
  );
}