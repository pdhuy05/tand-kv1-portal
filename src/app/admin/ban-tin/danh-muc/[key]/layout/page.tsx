"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import dynamicImport from "next/dynamic";
import Link from "next/link";
import { useAdminKey } from "../../../../AdminShell";
import { useDialog } from "../../../../AdminDialog";

import CardPreview from "./CardPreview";
import { TEMPLATES, applyTemplate, type Template } from "./templates";

const GridEditor = dynamicImport(() => import("./GridEditor"), { ssr: false });

export type CardLite = { _id: string; title: string; imageUrl?: string; coverUrl?: string; coverType?: "image" | "pdf" | "video" | ""; active?: boolean };
export type BlockItem = { cardId: string; x: number; y: number; w: number; h: number };
type Mode = "auto" | "custom";
type Fit = "contain" | "cover";

const MIN_COLS = 4;
const MAX_COLS = 24;
const GAP = 12; // khoảng cách giữa các khối (px) — trang /ban-tin dùng cùng số này
const REF_W = 1200; // bề rộng chuẩn: "chiều cao 1 hàng" đo ở 1200px rồi co giãn theo màn hình
const TITLE_PX = 44; // chỗ cho dòng tiêu đề phía trên ảnh

const sectionLabel = "font-mono text-[11px] font-medium uppercase tracking-widest text-[var(--muted)]";
const stepBtn = "h-8 w-8 text-base leading-none transition-colors hover:bg-[var(--page)] disabled:cursor-not-allowed disabled:opacity-30";

const snapshotOf = (s: { mode: Mode; columns: number; cols: number; rowHeight: number; fit: Fit; items: BlockItem[] }) =>
  JSON.stringify({ ...s, items: [...s.items].sort((a, b) => a.cardId.localeCompare(b.cardId)).map((i) => [i.cardId, i.x, i.y, i.w, i.h]) });

function Stepper({ value, onChange, min, max, step = 1, label }: { value: number; onChange: (n: number) => void; min: number; max: number; step?: number; label: string }) {
  return (
    <div className="flex shrink-0 items-stretch border border-[var(--line)]">
      <button type="button" className={stepBtn} onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} aria-label={`Giảm ${label}`}>−</button>
      <output aria-live="polite" className="flex w-11 items-center justify-center border-x border-[var(--line)] font-mono text-sm font-semibold">{value}</output>
      <button type="button" className={stepBtn} onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} aria-label={`Tăng ${label}`}>+</button>
    </div>
  );
}

export default function BulletinLayoutEditorPage() {
  const { key: adminKey } = useAdminKey();
  const { toast, confirm } = useDialog();
  const params = useParams<{ key: string }>();
  const catKey = String(params.key || "");

  const [label, setLabel] = useState("");
  const [cards, setCards] = useState<CardLite[]>([]);
  const [mode, setMode] = useState<Mode>("auto");
  const [columns, setColumns] = useState(2);
  const [cols, setCols] = useState(12);
  const [rowHeight, setRowHeight] = useState(60);
  const [fit, setFit] = useState<Fit>("contain");
  const [items, setItems] = useState<BlockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [baseline, setBaseline] = useState<string | null>(null);
  const [savedNow, setSavedNow] = useState(false);
  const [justAddedId, setJustAddedId] = useState<string | null>(null);

  // Đo bề rộng khung thiết kế để chiều cao hàng ở đây tỉ lệ đúng như ngoài trang /ban-tin
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasW, setCanvasW] = useState(900);
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setCanvasW(el.clientWidth || 900);
      window.dispatchEvent(new Event("resize")); // để lưới kéo thả đo lại bề rộng
    });
    ro.observe(el);
    setCanvasW(el.clientWidth || 900);
    return () => ro.disconnect();
  }, [loading, mode]);
  const [winH, setWinH] = useState(800);
  useEffect(() => {
    const onResize = () => setWinH(window.innerHeight);
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  const rowPx = Math.max(10, Math.round((rowHeight * canvasW) / REF_W));

  useEffect(() => {
    if (!adminKey || !catKey) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/admin/bulletin/categories/${catKey}/layout`, { headers: { "x-admin-key": adminKey } })
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        if (d.error) return setError(d.error);
        const c = d.category;
        setLabel(c.label);
        setCards(d.cards || []);
        setMode(c.layoutMode);
        setColumns(c.columns);
        setCols(c.gridCols);
        setRowHeight(c.rowHeight);
        setFit(c.fit);
        setItems(c.blocks || []);
        setBaseline(snapshotOf({ mode: c.layoutMode, columns: c.columns, cols: c.gridCols, rowHeight: c.rowHeight, fit: c.fit, items: c.blocks || [] }));
      })
      .catch(() => setError("Không tải được dữ liệu."))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [adminKey, catKey]);

  const current = useMemo(() => snapshotOf({ mode, columns, cols, rowHeight, fit, items }), [mode, columns, cols, rowHeight, fit, items]);
  const dirty = baseline !== null && current !== baseline;
  const saved = savedNow && !dirty;

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const cardById = useMemo(() => new Map(cards.map((c) => [c._id, c])), [cards]);
  const placed = new Set(items.map((i) => i.cardId));
  const available = cards.filter((c) => !placed.has(c._id));

  /** Chiều cao (số hàng) vừa khít ảnh 16:9 + dòng tiêu đề khi khối rộng w cột */
  const hFor = (w: number, n = cols, rh = rowHeight) => Math.max(2, Math.ceil(((w / n) * REF_W * (9 / 16) + TITLE_PX) / rh));
  const third = (n = cols) => Math.max(1, Math.round(n / 3));
  const half = (n = cols) => Math.max(1, Math.round(n / 2));

  /** Xếp lần lượt từ trái sang phải, hết dòng thì xuống dòng. */
  function flow(ids: string[], w: number, startY = 0, n = cols, rh = rowHeight): BlockItem[] {
    const h = hFor(w, n, rh);
    const out: BlockItem[] = [];
    let x = 0;
    let y = startY;
    for (const cardId of ids) {
      if (x + w > n) {
        x = 0;
        y += h;
      }
      out.push({ cardId, x, y, w, h });
      x += w;
    }
    return out;
  }

  function addMany(ids: string[]) {
    setItems((prev) => [...prev, ...flow(ids, third(), prev.reduce((m, it) => Math.max(m, it.y + it.h), 0))]);
    if (ids.length === 1) {
      setJustAddedId(ids[0]);
      window.setTimeout(() => setJustAddedId((cur) => (cur === ids[0] ? null : cur)), 900);
    }
  }

  const [history, setHistory] = useState<{ mode: Mode; cols: number; rowHeight: number; items: BlockItem[] }[]>([]);
  const remember = () => setHistory((h) => [...h.slice(-29), { mode, cols, rowHeight, items }]);

  function undo() {
    const last = history[history.length - 1];
    if (!last) return;
    setMode(last.mode);
    setCols(last.cols);
    setRowHeight(last.rowHeight);
    setItems(last.items);
    setHistory((h) => h.slice(0, -1));
  }

  // Chỉ giữ mẫu dùng được trọn vẹn với số tin hiện có; mẫu khớp đúng số tin xếp trước
  const score = (t: Template) => (t.slots.length === cards.length ? 2 : cards.length % t.slots.length === 0 ? 1 : 0);
  const fitting = TEMPLATES.filter((t) => t.slots.length <= cards.length).sort((a, b) => score(b) - score(a));

  function useTemplate(t: Template) {
    remember();
    setMode("custom");
    setCols(12);
    setRowHeight(60);
    setItems(applyTemplate(t, cards.map((c) => c._id)));
  }

  async function copyLink(id: string) {
    const url = `${window.location.origin}/ban-tin/${id}`;
    try {
      // Mạng nội bộ chạy http:// nên navigator.clipboard có thể không tồn tại
      if (navigator.clipboard) await navigator.clipboard.writeText(url);
      else {
        const t = document.createElement("textarea");
        t.value = url;
        document.body.appendChild(t);
        t.select();
        const ok = document.execCommand("copy");
        t.remove();
        if (!ok) throw new Error();
      }
      toast.success("Đã sao chép đường dẫn.");
    } catch {
      toast.error("Không sao chép được. Hãy mở trang rồi chép từ thanh địa chỉ.");
    }
  }

  function setWidth(cardId: string, w: number) {
    setItems((prev) => prev.map((it) => (it.cardId === cardId ? { ...it, w, x: Math.min(it.x, cols - w), h: hFor(w) } : it)));
  }

  function changeCols(next: number) {
    const n = Math.max(MIN_COLS, Math.min(MAX_COLS, next));
    if (n === cols) return;
    setCols(n);
    setItems((prev) =>
      prev.map((it) => {
        const w = Math.min(Math.max(1, Math.round((it.w * n) / cols)), n);
        return { ...it, w, x: Math.min(Math.round((it.x * n) / cols), n - w) };
      }),
    );
  }

  function chooseMode(m: Mode) {
    setMode(m);
    // Lần đầu chuyển sang tùy chỉnh mà chưa có khối nào: tự xếp sẵn 3 cột cho khỏi trống
    if (m === "custom" && items.length === 0 && cards.length > 0) setItems(flow(cards.map((c) => c._id), third()));
  }

  async function save() {
    setSaving(true);
    setError("");
    const snap = current;
    try {
      const r = await fetch(`/api/admin/bulletin/categories/${catKey}/layout`, {
        method: "PUT",
        headers: { "x-admin-key": adminKey, "Content-Type": "application/json" },
        body: JSON.stringify({ mode, columns, cols, rowHeight, fit, items }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Không lưu được bố cục.");
      setBaseline(snap);
      setSavedNow(true);
      toast.success("Đã lưu bố cục.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  async function clearAll() {
    if (!(await confirm({ title: "Xóa hết các khối?", message: "Các card vẫn còn, chỉ bỏ khỏi bố cục. Bạn vẫn phải bấm Lưu để áp dụng.", tone: "danger", confirmText: "Xóa hết khối" }))) return;
    setItems([]);
  }

  const totalRows = Math.max(6, ...items.map((i) => i.y + i.h));
  const fitWidth = Math.max(360, Math.floor(((winH - 160 - totalRows * GAP) * REF_W) / (totalRows * rowHeight)));

  const gridBg: React.CSSProperties = {
    backgroundImage: "linear-gradient(to right, rgba(17,17,17,.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(17,17,17,.08) 1px, transparent 1px)",
    backgroundSize: `calc((100% + ${GAP}px) / ${cols}) ${rowPx + GAP}px`,
    minHeight: (rowPx + GAP) * 6,
  };

  const segBtn = (on: boolean) => `min-h-[34px] flex-1 border px-2 text-[13px] font-semibold transition-colors ${on ? "border-ink bg-ink text-paper" : "border-[var(--line)] hover:bg-[var(--page)]"}`;
  const miniBtn = "min-h-[32px] border border-[var(--line)] px-1 text-xs font-semibold transition-colors hover:bg-[var(--ink)] hover:text-paper disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <main className="mx-auto max-w-7xl px-4 py-4">
      {/* Thanh trên cùng đã ghi "Danh mục bản tin" nên ở đây chỉ còn nút quay lại + tên danh mục đang thiết kế */}
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <Link href="/admin/ban-tin/danh-muc" className="text-sm font-semibold text-[var(--muted)] hover:text-[var(--brand-dark)] hover:underline">← Danh mục</Link>
          <h2 className="text-xl font-extrabold text-[var(--ink)]">Bố cục: {label || catKey}</h2>
        </div>
        <Link href="/ban-tin" target="_blank" className="text-sm font-semibold underline underline-offset-2 hover:text-[var(--brand-dark)]">Xem trang bản tin ↗</Link>
      </div>

      {error && <p role="alert" className="mt-4 border border-red-300 bg-red-50 p-3.5 text-sm text-red-800">{error}</p>}

      {loading ? (
        <div className="mt-5 grid gap-4 lg:grid-cols-[16.5rem_1fr]" aria-busy="true">
          <div className="h-80 animate-pulse bg-[var(--page)]" />
          <div className="h-96 animate-pulse bg-[var(--page)]" />
        </div>
      ) : !error || cards.length > 0 || label ? (
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[16.5rem_1fr]">
          {/* ---------- Cột trái: thiết lập (gọn) ---------- */}
          <div className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-[4.75rem] lg:h-[calc(100dvh-5.5rem)] lg:overflow-y-auto">
            <aside className="shrink-0 border border-[var(--line)] bg-paper">
            <div className="space-y-2.5 p-3">
              <div className="flex gap-1.5" role="group" aria-label="Kiểu bố cục">
                <button type="button" className={segBtn(mode === "auto")} aria-pressed={mode === "auto"} onClick={() => chooseMode("auto")} title="Card tự chia đều theo số cột">Tự động</button>
                <button type="button" className={segBtn(mode === "custom")} aria-pressed={mode === "custom"} onClick={() => chooseMode("custom")} title="Tự kéo thả vị trí và kích thước từng card">Tùy chỉnh</button>
              </div>

              {mode === "auto" ? (
                <div className="flex items-center justify-between gap-3">
                  <span className={sectionLabel}>Số cột</span>
                  <Stepper value={columns} onChange={setColumns} min={1} max={4} label="số cột" />
                </div>
              ) : (
                <>
                  {/* Chỉ hiện khi còn card chưa xếp */}
                  {available.length > 0 && (
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <h2 className={sectionLabel}>Chưa xếp ({available.length})</h2>
                        {available.length > 1 && (
                          <button type="button" onClick={() => addMany(available.map((c) => c._id))} className="text-xs font-semibold underline underline-offset-2 hover:text-[var(--brand-dark)]">Thêm tất cả</button>
                        )}
                      </div>
                      <ul className="mt-2 max-h-[30vh] space-y-1 overflow-y-auto">
                        {available.map((c) => (
                          <li key={c._id}>
                            <button type="button" onClick={() => addMany([c._id])} aria-label={`Thêm "${c.title}" vào bố cục`} className="flex w-full items-center gap-2 border border-[var(--line)] p-1 text-left transition-colors hover:bg-[var(--ink)] hover:text-paper">
                              <span className="block h-8 w-12 shrink-0 overflow-hidden bg-[var(--page)]"><CardPreview card={c} fit="cover" empty="" /></span>
                              <span className="line-clamp-2 min-w-0 flex-1 text-xs leading-snug">{c.title}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {cards.length === 0 && (
                    <p className="text-xs text-[var(--muted)]">
                      Danh mục chưa có card. <Link href={`/admin/ban-tin/card?category=${catKey}`} className="font-semibold text-[var(--ink)] underline">Thêm card</Link>
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-3" title="Càng nhiều cột càng chia nhỏ được">
                    <span className={sectionLabel}>Cột lưới</span>
                    <Stepper value={cols} onChange={changeCols} min={MIN_COLS} max={MAX_COLS} label="số cột lưới" />
                  </div>
                </>
              )}

                <div>
                  <p className={sectionLabel}>Hiện ảnh</p>
                  <div className="mt-1.5 flex gap-1.5" role="group" aria-label="Cách hiện ảnh">
                    <button type="button" className={segBtn(fit === "contain")} aria-pressed={fit === "contain"} onClick={() => setFit("contain")} title="Thấy trọn ảnh, có thể thừa viền đen">Trọn ảnh</button>
                    <button type="button" className={segBtn(fit === "cover")} aria-pressed={fit === "cover"} onClick={() => setFit("cover")} title="Ảnh phủ đầy khối, có thể bị cắt mép">Phủ đầy</button>
                  </div>
                </div>

            </div>

            <div className="border-t border-[var(--line)] p-3">
              <button
                type="button"
                onClick={save}
                disabled={saving || saved}
                aria-live="polite"
                className={`min-h-[40px] w-full px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed ${saved ? "border border-[var(--line)] bg-[var(--page)] text-[var(--muted)]" : "bg-[var(--brand)] text-white hover:bg-[var(--brand-dark)] disabled:opacity-60"}`}
              >
                {saving ? "Đang lưu…" : saved ? "Đã lưu" : dirty ? "Lưu bố cục •" : "Lưu bố cục"}
              </button>
            </div>
          </aside>
            {cards.length > 0 && (
              <section className="flex min-h-48 flex-1 flex-col border border-[var(--line)] bg-paper" aria-label="Mẫu bố cục đề xuất">
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--line)] px-3 py-2">
                  <h2 className="text-sm font-bold">{fitting.length} mẫu cho {cards.length} tin</h2>
                  <button type="button" onClick={undo} disabled={history.length === 0} className="text-sm font-semibold underline underline-offset-2 disabled:opacity-30">Hoàn tác</button>
                </div>
                <ul className="tpl-scroll grid max-h-80 min-h-0 flex-1 grid-cols-3 content-start gap-1.5 overflow-y-auto p-2 lg:max-h-none">
                  {fitting.map((t) => {
                    const shape = applyTemplate(t, Array.from({ length: Math.min(12, cards.length) }, (_, i) => String(i)));
                    const rows = Math.max(...shape.map((b) => b.y + b.h));
                    const on = mode === "custom" && snapshotOf({ mode, columns, cols, rowHeight, fit, items }) === snapshotOf({ mode, columns, cols: 12, rowHeight: 60, fit, items: applyTemplate(t, cards.map((c) => c._id)) });
                    return (
                      <li key={t.id}>
                        <button type="button" onClick={() => useTemplate(t)} aria-pressed={on} aria-label={t.name} title={t.name} className={`block w-full rounded border-2 p-1 transition-colors hover:border-[var(--ink)] ${on ? "border-[var(--brand)]" : "border-[var(--line)]"}`}>
                          <svg viewBox={`0 0 120 ${rows * 6}`} className="h-10 w-full" preserveAspectRatio="none" aria-hidden>
                            {shape.map((b, i) => <rect key={i} x={b.x * 10 + 2} y={b.y * 6 + 2} width={b.w * 10 - 4} height={b.h * 6 - 4} fill={i === 0 ? "var(--brand)" : "var(--ink)"} opacity={i === 0 ? 0.85 : 0.25} />)}
                          </svg>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}
          </div>

          <div className="min-w-0 space-y-4 self-stretch">
          {/* ---------- Khung thiết kế / xem trước ---------- */}
          <section className="border border-[var(--line)] bg-paper p-3 lg:sticky lg:top-[4.75rem]" aria-label="Khung thiết kế bố cục">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className={sectionLabel}>{mode === "custom" ? "Bố cục trang" : "Chế độ tự động"}</h2>
              {mode === "custom" && (
                <p className="flex items-center gap-3 font-mono text-[11px] uppercase tracking-widest text-[var(--muted)]">
                  {items.length} khối
                  {items.length > 0 && <button type="button" onClick={clearAll} className="normal-case tracking-normal text-red-700 underline underline-offset-2">Xóa hết</button>}
                </p>
              )}
            </div>

            {mode === "auto" ? (
              <div className="border border-dashed border-[var(--line)] px-6 py-14 text-center">
                <p className="font-serif text-lg font-black">Card tự chia thành {columns} cột đều nhau</p>
                <p className="mx-auto mt-1 max-w-md text-sm text-[var(--muted)]">Muốn card to nhỏ khác nhau hoặc đặt đúng chỗ mình muốn? Bấm “Tùy chỉnh” bên trái để kéo thả.</p>
              </div>
            ) : (
              <div ref={canvasRef} className="relative mx-auto w-full bg-[var(--page)]/40" style={{ ...gridBg, maxWidth: fitWidth }}>
                {items.length === 0 ? (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-6 text-center">
                    <p className="font-serif text-lg font-black">Chưa có khối nào</p>
                    <p className="max-w-xs text-sm text-[var(--muted)]">Bấm vào một card bên trái, hoặc chọn “Xếp nhanh theo mẫu”.</p>
                  </div>
                ) : (
                  <GridEditor cols={cols} rowPx={rowPx} gap={GAP} fit={fit} items={items} cardById={cardById} onChange={setItems} onBegin={remember} onRemove={(id) => setItems((p) => p.filter((it) => it.cardId !== id))} onSetWidth={setWidth} justAddedId={justAddedId} />
                )}
              </div>
            )}
          </section>
          {cards.length > 0 && (
            <details className="rounded-lg border border-[var(--line)] bg-paper p-3">
              <summary className="cursor-pointer text-sm font-bold">Đường dẫn chi tiết ({cards.length})</summary>
              <ul className="mt-1 divide-y divide-[var(--line)]">
                {cards.map((c) => (
                  <li key={c._id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                    <span className="min-w-0 flex-1 basis-52">
                      <span className="block truncate text-sm font-semibold">{c.title}</span>
                      <span className="block truncate text-xs text-[var(--muted)]">/ban-tin/{c._id}{c.active === false && " (đang ẩn, người xem không mở được)"}</span>
                    </span>
                    <button type="button" onClick={() => copyLink(c._id)} className={`${miniBtn} px-3`}>Sao chép</button>
                    <a href={`/ban-tin/${c._id}`} target="_blank" rel="noreferrer" className={`${miniBtn} flex items-center px-3`}>Mở trang</a>
                  </li>
                ))}
              </ul>
            </details>
          )}
          </div>
        </div>
      ) : null}

      <style jsx global>{`
        @keyframes popIn { 0% { opacity: 0; transform: scale(0.9); } 60% { opacity: 1; transform: scale(1.02); } 100% { opacity: 1; transform: scale(1); } }
        .layout .react-grid-item { transition: transform .35s cubic-bezier(.2,.8,.2,1), width .35s cubic-bezier(.2,.8,.2,1), height .35s cubic-bezier(.2,.8,.2,1); border-radius: 8px; }
        .layout .react-grid-item.react-draggable-dragging, .layout .react-grid-item.resizing { transition: none; }
        @media (prefers-reduced-motion: reduce) { .layout .react-grid-item { transition: none; } }
        .tpl-scroll { scrollbar-width: thin !important; }
        .tpl-scroll::-webkit-scrollbar { display: block !important; width: 8px !important; }
        .tpl-scroll::-webkit-scrollbar-thumb { background: var(--line); border-radius: 4px; }
        .layout .react-grid-placeholder { background: var(--ink); opacity: 0.12; outline: 2px dashed var(--ink); outline-offset: -2px; }
        .layout .react-grid-item.react-draggable-dragging, .layout .react-grid-item.resizing { z-index: 20; box-shadow: 4px 4px 0 0 var(--ink); }
        .layout .react-resizable-handle { width: 22px; height: 22px; }
        .layout .react-resizable-handle::after { right: 5px; bottom: 5px; width: 9px; height: 9px; border-right: 2px solid var(--ink); border-bottom: 2px solid var(--ink); }
      `}</style>
    </main>
  );
}