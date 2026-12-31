"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import dynamicImport from "next/dynamic";
import Link from "next/link";
import { useAdminKey } from "../../../AdminShell";
import { useDialog } from "../../../AdminDialog";

const GridEditor = dynamicImport(() => import("./GridEditor"), { ssr: false });

export type Posting = {
  _id: string;
  title: string;
  content: string;
  fileUrl: string;
  fileType: string;
  pinned: boolean;
  active: boolean;
};
export type LayoutItem = { postingId: string; x: number; y: number; w: number; h: number };

const MIN_COLS = 4;
const MAX_COLS = 24;
const GAP = 8; // khoảng cách giữa các khối (px) — cũng dùng để vẽ lưới nền cho khớp

const TYPE_LABEL: Record<string, string> = { pdf: "PDF", image: "Ảnh", doc: "Văn bản" };

const sectionLabel = "font-mono text-[11px] font-medium uppercase tracking-widest text-[var(--muted)]";

/** Ảnh chụp trạng thái layout để biết có thay đổi chưa lưu hay không (không phụ thuộc thứ tự mảng) */
const snapshotOf = (cols: number, rowHeight: number, items: LayoutItem[]) =>
  JSON.stringify({
    cols,
    rowHeight,
    items: [...items].sort((a, b) => a.postingId.localeCompare(b.postingId)).map((i) => [i.postingId, i.x, i.y, i.w, i.h]),
  });

export default function LayoutEditorPage() {
  const { key: adminKey } = useAdminKey();
  const { toast } = useDialog();
  const params = useParams<{ key: string }>();
  const sectionKey = String(params.key || "");

  const [section, setSection] = useState<{ label: string } | null>(null);
  const [postings, setPostings] = useState<Posting[]>([]);
  const [items, setItems] = useState<LayoutItem[]>([]);
  const [cols, setCols] = useState(12);
  const [rowHeight, setRowHeight] = useState(36);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [justAddedId, setJustAddedId] = useState<string | null>(null);
  const [baseline, setBaseline] = useState<string | null>(null); // trạng thái đã lưu gần nhất (hoặc lúc mới tải)
  const [savedNow, setSavedNow] = useState(false); // đã bấm lưu trong phiên này

  useEffect(() => {
    if (!adminKey || !sectionKey) return;
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetch(`/api/admin/sections/${sectionKey}/layout`, { headers: { "x-admin-key": adminKey } }).then((r) => r.json()),
      fetch(`/api/admin/postings?section=${sectionKey}`, { headers: { "x-admin-key": adminKey } }).then((r) => r.json()),
    ]).then(([layoutData, postingsData]) => {
      if (cancelled) return;
      if (layoutData.error) {
        setError(layoutData.error);
      } else {
        const c = layoutData.layout?.cols || 12;
        const rh = layoutData.layout?.rowHeight || 36;
        const its: LayoutItem[] = (layoutData.layout?.items || []).map((it: LayoutItem) => ({ ...it, postingId: String(it.postingId) }));
        setSection(layoutData.section);
        setCols(c);
        setRowHeight(rh);
        setItems(its);
        setBaseline(snapshotOf(c, rh, its));
      }
      setPostings(postingsData.items || []);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [adminKey, sectionKey]);

  const current = useMemo(() => snapshotOf(cols, rowHeight, items), [cols, rowHeight, items]);
  const dirty = baseline !== null && current !== baseline;
  const saved = savedNow && !dirty;

  // Cảnh báo khi đóng tab lúc còn thay đổi chưa lưu
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const placedIds = new Set(items.map((it) => it.postingId));
  const available = postings.filter((p) => !placedIds.has(p._id));
  const postingById = new Map(postings.map((p) => [p._id, p]));

  /** Thêm các nội dung vào cuối layout, xếp từ trái sang phải rồi xuống dòng */
  function addMany(ids: string[]) {
    const w = Math.max(1, Math.min(cols, Math.round(cols / 3)));
    const h = 4;
    setItems((prev) => {
      let y = prev.reduce((m, it) => Math.max(m, it.y + it.h), 0);
      let x = 0;
      const next = [...prev];
      for (const postingId of ids) {
        if (x + w > cols) {
          x = 0;
          y += h;
        }
        next.push({ postingId, x, y, w, h });
        x += w;
      }
      return next;
    });
    if (ids.length === 1) {
      const id = ids[0];
      setJustAddedId(id);
      window.setTimeout(() => setJustAddedId((cur) => (cur === id ? null : cur)), 900);
    }
  }
  function removeFromCanvas(postingId: string) {
    setItems((prev) => prev.filter((it) => it.postingId !== postingId));
  }

  // Đổi số cột: thu các khối đang tràn ra ngoài về trong lưới mới
  function changeCols(next: number) {
    const n = Math.max(MIN_COLS, Math.min(MAX_COLS, next));
    if (n === cols) return;
    setCols(n);
    setItems((prev) =>
      prev.map((it) => {
        const w = Math.min(it.w, n);
        return { ...it, w, x: Math.min(it.x, n - w) };
      }),
    );
  }

  async function save() {
    setSaving(true);
    setError("");
    const snap = current;
    try {
      const r = await fetch(`/api/admin/sections/${sectionKey}/layout`, {
        method: "PUT",
        headers: { "x-admin-key": adminKey, "Content-Type": "application/json" },
        body: JSON.stringify({ cols, rowHeight, items }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Không lưu được layout.");
      setBaseline(snap);
      setSavedNow(true);
      toast.success("Đã lưu layout.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const gridBg: React.CSSProperties = {
    backgroundImage: "linear-gradient(to right, rgba(17,17,17,.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(17,17,17,.08) 1px, transparent 1px)",
    backgroundSize: `calc((100% + ${GAP}px) / ${cols}) ${rowHeight + GAP}px`,
    minHeight: (rowHeight + GAP) * 10,
  };

  return (
    <main>
      <p className="text-sm text-[var(--muted)]">
        <Link href="/admin/sections" className="font-medium hover:text-[var(--brand-dark)] hover:underline">
          Chuyên mục trang chủ
        </Link>
        <span className="mx-1.5">/</span>
        <span>Thiết kế layout</span>
      </p>
      <h1 className="mt-1 text-2xl font-extrabold text-[var(--ink)]">{section?.label || sectionKey}</h1>
      <p className="mt-1.5 max-w-3xl text-sm text-[var(--muted)]">
        Bấm nội dung bên trái để thêm vào khung. Kéo khối để di chuyển, kéo góc dưới-phải để đổi kích thước. Không thiết kế thì để trống — trang công khai sẽ tự hiện danh sách mặc định.
      </p>

      {error && (
        <p role="alert" className="mt-4 animate-[fadeIn_.2s_ease] border border-red-300 bg-red-50 p-3.5 text-sm text-red-800">
          {error}
        </p>
      )}

      {loading ? (
        <div className="mt-5 grid gap-4 lg:grid-cols-[18rem_1fr]" aria-busy="true">
          <div className="h-72 animate-pulse bg-[var(--page)]" />
          <div className="h-96 animate-pulse bg-[var(--page)]" />
        </div>
      ) : (
        <div className="mt-5 grid items-start gap-4 lg:grid-cols-[18rem_1fr]">
          {/* ---------- Cột trái: nội dung chưa xếp, lưới, nút lưu ---------- */}
          <aside className="border border-[var(--line)] bg-paper lg:sticky lg:top-[4.75rem]">
            <div className="p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className={sectionLabel}>Chưa xếp ({available.length})</h2>
                {available.length > 1 && (
                  <button type="button" onClick={() => addMany(available.map((p) => p._id))} className="text-xs font-semibold text-[var(--ink)] underline underline-offset-2 hover:text-[var(--brand-dark)]">
                    Thêm tất cả
                  </button>
                )}
              </div>

              <ul className="mt-3 max-h-[46vh] space-y-1.5 overflow-y-auto">
                {available.map((p, i) => (
                  <li key={p._id} className="animate-[slideIn_.25s_ease_both]" style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}>
                    <button
                      type="button"
                      onClick={() => addMany([p._id])}
                      aria-label={`Thêm "${p.title}" vào layout`}
                      className="group flex w-full items-center gap-3 border border-[var(--line)] px-3 py-2.5 text-left transition-colors hover:bg-[var(--ink)] hover:text-paper"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="line-clamp-2 block text-sm font-medium leading-snug">{p.title}</span>
                        {p.fileType && (
                          <span className="mt-0.5 block font-mono text-[10px] uppercase tracking-widest text-[var(--muted)] group-hover:text-paper/70">
                            {TYPE_LABEL[p.fileType] || p.fileType}
                          </span>
                        )}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] uppercase tracking-widest opacity-0 transition-opacity group-hover:opacity-100">Thêm</span>
                    </button>
                  </li>
                ))}
                {available.length === 0 && (
                  <li className="border border-dashed border-[var(--line)] px-3 py-4 text-center text-sm text-[var(--muted)]">
                    {postings.length === 0 ? (
                      <>
                        Chưa có bài nào trong chuyên mục này.
                        <br />
                        Đăng bài ở{" "}
                        <Link href="/admin/postings" className="font-semibold text-[var(--ink)] underline underline-offset-2 hover:text-[var(--brand-dark)]">
                          Niêm yết &amp; Thông báo
                        </Link>{" "}
                        trước.
                      </>
                    ) : (
                      "Đã xếp hết nội dung vào layout."
                    )}
                  </li>
                )}
              </ul>
            </div>

            <div className="border-t border-[var(--line)] p-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className={sectionLabel}>Số cột lưới</p>
                  <p className="mt-0.5 text-xs text-[var(--muted)]">Càng nhiều cột càng chia nhỏ được.</p>
                </div>
                <div className="flex shrink-0 items-stretch border border-[var(--line)]">
                  <button
                    type="button"
                    onClick={() => changeCols(cols - 1)}
                    disabled={cols <= MIN_COLS}
                    aria-label="Giảm số cột"
                    className="h-9 w-9 text-lg leading-none transition-colors hover:bg-[var(--page)] disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    −
                  </button>
                  <output aria-live="polite" className="flex w-10 items-center justify-center border-x border-[var(--line)] font-mono text-sm font-semibold">
                    {cols}
                  </output>
                  <button
                    type="button"
                    onClick={() => changeCols(cols + 1)}
                    disabled={cols >= MAX_COLS}
                    aria-label="Tăng số cột"
                    className="h-9 w-9 text-lg leading-none transition-colors hover:bg-[var(--page)] disabled:cursor-not-allowed disabled:opacity-30"
                  >
                    +
                  </button>
                </div>
              </div>
            </div>

            <div className="border-t border-[var(--line)] p-4">
              <button
                type="button"
                onClick={save}
                disabled={saving || saved}
                aria-live="polite"
                className={`min-h-[44px] w-full px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed ${
                  saved
                    ? "border border-[var(--line)] bg-[var(--page)] text-[var(--muted)]"
                    : "bg-[var(--brand)] text-white hover:bg-[var(--brand-dark)] disabled:opacity-60"
                }`}
              >
                {saving ? "Đang lưu…" : saved ? "Đã lưu" : "Lưu layout"}
              </button>
              {dirty && !saving && <p className="mt-2 text-center text-xs text-[var(--muted)]">Có thay đổi chưa lưu.</p>}
            </div>
          </aside>

          {/* ---------- Khung thiết kế ---------- */}
          <section className="border border-[var(--line)] bg-paper p-3 sm:p-4" aria-label="Khung thiết kế layout">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className={sectionLabel}>Bố cục trang</h2>
              <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--muted)]">{items.length} khối</p>
            </div>
            <div className="relative bg-[var(--page)]/40" style={gridBg}>
              {items.length === 0 ? (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-6 text-center">
                  <p className="font-serif text-lg font-black">Chưa có khối nào</p>
                  <p className="max-w-xs text-sm text-[var(--muted)]">Bấm vào một nội dung bên trái để thêm vào khung — khối sẽ xuất hiện ngay tại đây.</p>
                </div>
              ) : (
                <GridEditor
                  cols={cols}
                  rowHeight={rowHeight}
                  gap={GAP}
                  items={items}
                  postingById={postingById}
                  onChange={setItems}
                  onRemove={removeFromCanvas}
                  justAddedId={justAddedId}
                />
              )}
            </div>
          </section>
        </div>
      )}

      <style jsx global>{`
        @keyframes slideIn {
          from { opacity: 0; transform: translateY(-4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes popIn {
          0% { opacity: 0; transform: scale(0.9); }
          60% { opacity: 1; transform: scale(1.02); }
          100% { opacity: 1; transform: scale(1); }
        }
        /* Ô giữ chỗ khi đang kéo */
        .layout .react-grid-placeholder {
          background: var(--ink);
          opacity: 0.12;
          outline: 2px dashed var(--ink);
          outline-offset: -2px;
        }
        /* Khối đang được kéo / đổi kích thước: nổi lên với bóng cứng */
        .layout .react-grid-item.react-draggable-dragging,
        .layout .react-grid-item.resizing {
          z-index: 20;
          box-shadow: 4px 4px 0 0 var(--ink);
        }
        /* Góc đổi kích thước lớn hơn cho dễ nắm */
        .layout .react-resizable-handle {
          width: 22px;
          height: 22px;
        }
        .layout .react-resizable-handle::after {
          right: 5px;
          bottom: 5px;
          width: 9px;
          height: 9px;
          border-right: 2px solid var(--ink);
          border-bottom: 2px solid var(--ink);
        }
      `}</style>
    </main>
  );
}