"use client";

import Pagination, { usePaging } from "@/components/Pagination";
import { useEffect, useMemo, useState } from "react";
import { useAdminKey } from "../AdminShell";
import { useDialog } from "../AdminDialog";
import { DEFAULT_COLOR, PRESET_COLORS, luminance, normalizeHex, resolveColor } from "@/lib/palette";

type Category = {
  _id: string;
  code: string;
  label: string;
  color: string;
  order: number;
  active: boolean;
  isDefault: boolean;
  hearingCount: number;
};

/* ---------- Biểu tượng ---------- */
function IconPlus(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} {...p}>
      <path d="M10 4.5v11M4.5 10h11" strokeLinecap="round" />
    </svg>
  );
}
function IconPencil(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} {...p}>
      <path d="M13.5 3.5 16.5 6.5 7 16H4v-3l9.5-9.5Z" strokeLinejoin="round" />
    </svg>
  );
}
function IconTrash(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} {...p}>
      <path d="M4.5 6h11M8 6V4.5h4V6M6 6l.6 10a1 1 0 0 0 1 .95h4.8a1 1 0 0 0 1-.95L14 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconArrowUp(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} {...p}>
      <path d="M10 15V5M5 9l5-5 5 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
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

/* ---------- Kiểu dùng chung ---------- */
const btnPrimary =
  "inline-flex min-h-[40px] items-center gap-2 bg-[var(--brand)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-dark)] disabled:cursor-not-allowed disabled:opacity-40";
const btnGhost =
  "inline-flex min-h-[40px] items-center gap-2 border border-[var(--line)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--page)]";
const fieldFocus = "focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20";
const input = `h-10 w-full border border-[var(--line)] bg-paper px-3 text-sm transition-colors ${fieldFocus}`;
const labelCls = "block text-sm font-semibold text-[var(--ink)]";
const hintCls = "mt-1 text-xs text-[var(--muted)]";

/* ---------- Chọn màu: màu gợi ý + bảng chọn màu tùy ý + nhập mã hex ---------- */
function ColorField({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const hex = resolveColor(value);
  const [text, setText] = useState(hex);
  useEffect(() => setText(hex), [hex]);

  const lum = luminance(hex);
  const invalid = normalizeHex(text) === null;

  function commitText() {
    const n = normalizeHex(text);
    if (n) onChange(n);
    else setText(hex);
  }

  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label="Màu gợi ý" className="flex flex-wrap gap-2">
        {PRESET_COLORS.map((p) => {
          const selected = hex === p.hex;
          return (
            <button
              key={p.hex}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={p.name}
              title={p.name}
              onClick={() => onChange(p.hex)}
              className={`h-8 w-8 border border-black/10 transition-transform ${
                selected ? "outline outline-2 outline-offset-2 outline-[var(--ink)]" : "hover:scale-110"
              }`}
              style={{ backgroundColor: p.hex }}
            />
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div>
          <span className="block text-xs font-semibold text-[var(--muted)]">Màu tùy ý</span>
          <label className="mt-1 flex h-10 cursor-pointer items-center gap-2 border border-[var(--line)] bg-paper pr-3 transition-colors hover:bg-[var(--page)] focus-within:ring-2 focus-within:ring-[var(--brand)]/20">
            <span className="relative block h-full w-10 shrink-0 border-r border-[var(--line)]" style={{ backgroundColor: hex }}>
              <input
                type="color"
                value={hex}
                onChange={(e) => onChange(e.target.value)}
                aria-label="Mở bảng chọn màu"
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </span>
            <span className="text-sm">Mở bảng màu</span>
          </label>
        </div>
        <div>
          <label htmlFor="color-hex" className="block text-xs font-semibold text-[var(--muted)]">
            Hoặc nhập mã màu
          </label>
          <input
            id="color-hex"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (/^#?[0-9a-f]{6}$/i.test(e.target.value.trim())) onChange(normalizeHex(e.target.value)!);
            }}
            onBlur={commitText}
            maxLength={7}
            spellCheck={false}
            placeholder="#7C3AED"
            aria-invalid={invalid || undefined}
            className={`${input} mt-1 w-32 font-mono uppercase ${invalid ? "border-red-600" : ""}`}
          />
        </div>
      </div>

      {(lum < 0.04 || lum > 0.75) && (
        <p className="text-xs text-[var(--muted)]">
          <strong className="font-semibold text-[var(--ink)]">Lưu ý:</strong> màu này rất {lum < 0.04 ? "tối" : "sáng"}, chấm màu có thể khó nhìn thấy trên
          trang tra cứu. Bạn xem ở phần &ldquo;Xem trước&rdquo; để chắc chắn.
        </p>
      )}
    </div>
  );
}

/* ---------- Xem trước đúng như trên trang tra cứu ---------- */
function Preview({ code, label, color }: { code: string; label: string; color: string }) {
  const c = resolveColor(color);
  const dot = <span className="h-2 w-2 shrink-0" style={{ backgroundColor: c }} aria-hidden />;
  return (
    <div className="flex flex-wrap items-center gap-x-8 gap-y-3 border border-dashed border-[var(--line)] bg-[var(--page)] px-4 py-3">
      <div>
        <p className="text-xs font-semibold text-[var(--muted)]">Nút lọc</p>
        <span className="mt-1 flex min-h-[40px] items-center gap-2 border border-ink bg-paper px-3 font-mono text-xs uppercase tracking-widest">
          {dot}
          {code || "MÃ"}
        </span>
      </div>
      <div>
        <p className="text-xs font-semibold text-[var(--muted)]">Bảng kết quả</p>
        <span className="mt-1 inline-flex items-center gap-1.5 bg-ink px-2 py-1 font-mono text-[11px] font-medium uppercase tracking-widest text-paper">
          {dot}
          {code || "MÃ"}
        </span>
        <p className="mt-1 text-xs text-[var(--muted)]">{label || "Tên danh mục"}</p>
      </div>
    </div>
  );
}

export default function CategoriesPage() {
  const { key } = useAdminKey();
  const { confirm, toast } = useDialog();
  const [items, setItems] = useState<Category[]>([]);
  const paging = usePaging(items, [7]);
  const { pageItems, start: pageStart } = paging;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [adding, setAdding] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newLabel, setNewLabel] = useState("");
  const [newColor, setNewColor] = useState(DEFAULT_COLOR);
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editColor, setEditColor] = useState(DEFAULT_COLOR);

  const headers = { "x-admin-key": key, "Content-Type": "application/json" };

  async function api(method: "POST" | "PATCH" | "DELETE", body: unknown, fallback: string) {
    const r = await fetch("/api/admin/categories", { method, headers, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || fallback);
    return d;
  }

  // Lần đầu hiện vòng xoay; các lần làm mới sau chạy ngầm để danh sách không bị nháy hay đóng ô đang sửa.
  async function load(initial = false) {
    if (initial) setLoading(true);
    try {
      const r = await fetch("/api/admin/categories", { headers: { "x-admin-key": key } });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Không tải được danh mục.");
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

  // Gợi ý sẵn một màu chưa dùng cho danh mục mới, đỡ phải chọn từ đầu
  const suggestedColor = useMemo(() => {
    const used = new Set(items.map((c) => resolveColor(c.color)));
    return PRESET_COLORS.find((p) => !used.has(p.hex))?.hex ?? DEFAULT_COLOR;
  }, [items]);

  function openAdd() {
    setEditingId(null);
    setNewColor(suggestedColor);
    setAdding(true);
  }

  function closeAdd() {
    setAdding(false);
    setNewCode("");
    setNewLabel("");
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    setError("");
    try {
      await api("POST", { code: newCode, label: newLabel, color: newColor }, "Không tạo được danh mục.");
      toast.success(`Đã thêm danh mục "${newLabel}".`);
      closeAdd();
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function patch(id: string, body: Record<string, unknown>) {
    setBusyId(id);
    setError("");
    try {
      await api("PATCH", { id, ...body }, "Không cập nhật được.");
      await load();
      toast.success("Đã cập nhật danh mục.");
      return true;
    } catch (err) {
      toast.error((err as Error).message);
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function remove(cat: Category) {
    const ok = await confirm({
      title: `Xóa danh mục "${cat.label}"?`,
      message: `Mã loại án ${cat.code} sẽ bị xóa khỏi danh sách bộ lọc và không thể khôi phục.`,
      tone: "danger",
      confirmText: "Xóa danh mục",
    });
    if (!ok) return;
    setBusyId(cat._id);
    setError("");
    try {
      await api("DELETE", { id: cat._id }, "Không xóa được.");
      await load();
      toast.success("Đã xóa danh mục.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  function startEdit(cat: Category) {
    setAdding(false);
    setEditingId(cat._id);
    setEditLabel(cat.label);
    setEditColor(resolveColor(cat.color));
  }

  async function saveEdit(id: string) {
    if (await patch(id, { label: editLabel, color: editColor })) setEditingId(null);
  }

  // Đổi chỗ hai danh mục liền kề: gửi cả hai cập nhật cùng lúc rồi làm mới một lần
  async function move(index: number, dir: -1 | 1) {
    const a = items[index];
    const b = items[index + dir];
    if (!a || !b) return;
    let aOrder = b.order;
    const bOrder = a.order;
    if (aOrder === bOrder) aOrder += dir; // hai mục trùng số thứ tự thì tách ra
    setBusyId(a._id);
    setError("");
    try {
      await Promise.all([api("PATCH", { id: a._id, order: aOrder }, "Không đổi được thứ tự."), api("PATCH", { id: b._id, order: bOrder }, "Không đổi được thứ tự.")]);
      await load();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  const activeCount = items.filter((c) => c.active).length;

  return (
    <main className="max-w-4xl">

      {error && (
        <p role="alert" className="mt-4 border border-red-300 bg-red-50 p-3.5 text-sm text-red-800">
          {error}
        </p>
      )}

      <section className="mt-5 border border-[var(--line)] bg-paper" aria-label="Danh sách danh mục">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3 sm:px-5">
          <p className="text-sm text-[var(--muted)]">
            <strong className="font-semibold text-[var(--ink)]">{items.length}</strong> danh mục, {activeCount} đang hiện
          </p>
          {!adding && (
            <button type="button" onClick={openAdd} className={btnPrimary}>
              <IconPlus className="h-4 w-4" /> Thêm danh mục
            </button>
          )}
        </div>

        {/* ---------- Thêm danh mục mới ---------- */}
        {adding && (
          <form onSubmit={createCategory} className="space-y-5 border-b border-[var(--line)] bg-[var(--page)]/50 px-4 py-5 sm:px-5">
            <p className="font-serif text-lg font-black">Danh mục mới</p>

            <div className="grid gap-4 sm:grid-cols-[9rem_1fr]">
              <div>
                <label htmlFor="new-code" className={labelCls}>
                  Mã loại án
                </label>
                <input
                  id="new-code"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))}
                  maxLength={12}
                  placeholder="PS"
                  autoFocus
                  required
                  className={`${input} mt-1.5 font-mono uppercase`}
                />
                <p className={hintCls}>Chữ in hoa hoặc số, tối đa 12 ký tự.</p>
              </div>
              <div>
                <label htmlFor="new-label" className={labelCls}>
                  Tên hiển thị
                </label>
                <input id="new-label" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Phá sản" required className={`${input} mt-1.5`} />
                <p className={hintCls}>Mã phải trùng với mã loại án trong file Excel thì mới tự nhận.</p>
              </div>
            </div>

            <div>
              <p className={`${labelCls} mb-2`}>Màu nhận diện</p>
              <ColorField value={newColor} onChange={setNewColor} />
            </div>

            <Preview code={newCode} label={newLabel} color={newColor} />

            <div className="flex flex-wrap gap-2">
              <button className={btnPrimary} disabled={creating || !newCode || !newLabel.trim()}>
                {creating ? <IconSpinner className="h-4 w-4 animate-spin" /> : <IconPlus className="h-4 w-4" />}
                Thêm danh mục
              </button>
              <button type="button" onClick={closeAdd} className={btnGhost}>
                Hủy
              </button>
            </div>
          </form>
        )}

        {/* ---------- Danh sách ---------- */}
        {loading ? (
          <div className="flex items-center gap-2 px-5 py-6 text-sm text-[var(--muted)]">
            <IconSpinner className="h-4 w-4 animate-spin" /> Đang tải…
          </div>
        ) : (
          <>
          <ul className="divide-y divide-[var(--line)]">
            {pageItems.map((cat, j) => {
              const i = pageStart + j;
              const isEditing = editingId === cat._id;
              const isBusy = busyId === cat._id;
              const inUse = cat.hearingCount > 0;

              if (isEditing) {
                return (
                  <li key={cat._id} className="space-y-5 bg-[var(--page)]/50 px-4 py-5 sm:px-5">
                    <div className="flex items-center gap-3">
                      <span className="h-8 w-8 shrink-0 border border-black/10" style={{ backgroundColor: resolveColor(editColor) }} aria-hidden />
                      <span className="bg-[var(--page)] px-2 py-1 font-mono text-xs font-bold uppercase tracking-wide">{cat.code}</span>
                      <p className="text-xs text-[var(--muted)]">Mã không đổi được. Muốn đổi mã, hãy tạo danh mục mới.</p>
                    </div>
                    <div>
                      <label htmlFor="edit-label" className={labelCls}>
                        Tên hiển thị
                      </label>
                      <input id="edit-label" value={editLabel} onChange={(e) => setEditLabel(e.target.value)} className={`${input} mt-1.5`} autoFocus />
                    </div>
                    <div>
                      <p className={`${labelCls} mb-2`}>Màu nhận diện</p>
                      <ColorField value={editColor} onChange={setEditColor} />
                    </div>
                    <Preview code={cat.code} label={editLabel} color={editColor} />
                    <div className="flex flex-wrap gap-2">
                      <button onClick={() => saveEdit(cat._id)} disabled={isBusy || !editLabel.trim()} className={btnPrimary}>
                        {isBusy && <IconSpinner className="h-4 w-4 animate-spin" />}
                        Lưu thay đổi
                      </button>
                      <button onClick={() => setEditingId(null)} className={btnGhost}>
                        Hủy
                      </button>
                    </div>
                  </li>
                );
              }

              return (
                <li key={cat._id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:px-5">
                  <div className="flex shrink-0 flex-col">
                    <button
                      disabled={i === 0 || busyId !== null}
                      onClick={() => move(i, -1)}
                      aria-label={`Đưa "${cat.label}" lên trên`}
                      className="p-0.5 text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-20"
                    >
                      <IconArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      disabled={i === items.length - 1 || busyId !== null}
                      onClick={() => move(i, 1)}
                      aria-label={`Đưa "${cat.label}" xuống dưới`}
                      className="rotate-180 p-0.5 text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-20"
                    >
                      <IconArrowUp className="h-4 w-4" />
                    </button>
                  </div>

                  <div className={`flex min-w-0 flex-1 basis-56 items-center gap-3 ${cat.active ? "" : "opacity-55"}`}>
                    <span className="h-8 w-8 shrink-0 border border-black/10" style={{ backgroundColor: resolveColor(cat.color) }} aria-hidden />
                    <span className="w-16 shrink-0 bg-[var(--page)] px-2 py-1 text-center font-mono text-xs font-bold uppercase tracking-wide">{cat.code}</span>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[var(--ink)]">{cat.label}</p>
                      <p className="text-xs text-[var(--muted)]">
                        {cat.hearingCount} phiên{cat.active ? "" : ", đang ẩn khỏi bộ lọc"}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      onClick={() => patch(cat._id, { active: !cat.active })}
                      disabled={isBusy}
                      title={cat.active ? "Ẩn khỏi bộ lọc trên trang tra cứu" : "Hiện lại trong bộ lọc"}
                      className="min-h-[36px] px-3 text-sm font-semibold text-[var(--muted)] transition-colors hover:bg-[var(--page)] hover:text-[var(--ink)]"
                    >
                      {cat.active ? "Ẩn" : "Hiện"}
                    </button>
                    <button
                      onClick={() => startEdit(cat)}
                      disabled={isBusy}
                      aria-label={`Sửa "${cat.label}"`}
                      title="Sửa tên và màu"
                      className="flex h-9 w-9 items-center justify-center text-[var(--muted)] hover:bg-[var(--page)] hover:text-[var(--ink)]"
                    >
                      <IconPencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => remove(cat)}
                      disabled={isBusy || inUse}
                      aria-label={`Xóa "${cat.label}"`}
                      title={inUse ? `Đang có ${cat.hearingCount} phiên dùng mã này. Hãy chọn Ẩn thay vì xóa.` : "Xóa danh mục"}
                      className="flex h-9 w-9 items-center justify-center text-[var(--muted)] hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[var(--muted)]"
                    >
                      {isBusy ? <IconSpinner className="h-4 w-4 animate-spin" /> : <IconTrash className="h-4 w-4" />}
                    </button>
                  </div>
                </li>
              );
            })}
            {items.length === 0 && <li className="px-5 py-8 text-center text-sm text-[var(--muted)]">Chưa có danh mục nào. Bấm &ldquo;Thêm danh mục&rdquo; để tạo.</li>}
          </ul>
          <Pagination p={paging} />
          </>
        )}
      </section>
    </main>
  );
}