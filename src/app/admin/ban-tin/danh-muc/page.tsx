"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAdminKey } from "../../AdminShell";
import { useDialog } from "../../AdminDialog";
import AdminDrawer from "../../AdminDrawer";
import BulletinIcon, { BULLETIN_ICONS, BULLETIN_ICON_GROUPS } from "@/components/BulletinIcon";
import { boardIcon } from "@/lib/boards";
import { slugify } from "@/lib/slug";
import Pagination, { usePaging } from "@/components/Pagination";

type Cat = { _id: string; key: string; label: string; description?: string; icon: string; columns: number; order: number; active: boolean; cardCount: number; layoutMode?: "auto" | "custom" };
type Form = { id: string | null; label: string; key: string; description: string; icon: string; columns: number; order: string };

const EMPTY: Form = { id: null, label: "", key: "", description: "", icon: "news", columns: 2, order: "" };
const LAYOUTS: Record<number, string> = { 1: "Bố cục 1x1 (1 cột, ảnh lớn)", 2: "2 cột", 3: "3 cột", 4: "4 cột" };

const btnPrimary = "inline-flex min-h-[40px] items-center justify-center gap-2 bg-ink px-4 text-sm font-semibold text-paper transition-colors hover:bg-accent active:translate-y-px disabled:cursor-not-allowed disabled:opacity-40";
const btnGhost = "inline-flex min-h-[40px] items-center justify-center gap-2 border border-neutral-300 bg-white px-4 text-sm font-semibold transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-40";
const btnSm = "inline-flex min-h-[34px] items-center justify-center border border-neutral-300 bg-white px-3 text-[13px] font-semibold transition-colors hover:border-ink";
// Nút tối: KHÔNG dùng chung với btnSm vì btnSm có bg-white, hai lớp nền cùng lúc sẽ đè nhau (chữ trắng trên nền trắng).
const btnDark = "inline-flex min-h-[34px] items-center justify-center border border-ink bg-ink px-3 text-[13px] font-semibold text-paper transition-colors hover:border-accent hover:bg-accent";
// Các cột của hàng danh mục (màn hình rộng): thứ tự | tên | bố cục | card | hiển thị | thao tác
const COLS = "lg:grid lg:grid-cols-[6.5rem_minmax(0,1fr)_9rem_5rem_8rem_13rem]";
const input = "w-full border border-neutral-300 bg-white px-3 text-sm transition-colors placeholder:text-neutral-400 focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/15";
const labelCls = "block text-[13px] font-semibold";

/** Bỏ dấu tiếng Việt + chữ thường, để gõ "phap luat" vẫn ra "Pháp luật" */
const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

/** Chọn icon gọn: chỉ chiếm 1 ô trong biểu mẫu (hiện icon đang chọn); bấm vào mới xổ bảng có ô tìm kiếm + icon chia nhóm.
 *  Chọn xong tự đóng. Esc hoặc bấm ra ngoài để đóng; Enter trong ô tìm kiếm = chọn icon đầu tiên khớp. */
function IconPicker({ value, onChange, labelledBy }: { value: string; onChange: (name: string) => void; labelledBy: string }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hover, setHover] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const cur = BULLETIN_ICONS.find((i) => i.name === value);

  useEffect(() => {
    if (!open) return;
    searchRef.current?.focus({ preventScroll: true });
    panelRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); // mở ở cuối trang thì tự cuộn cho thấy đủ bảng
    const onDown = (e: MouseEvent) => { if (!boxRef.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  const matched = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    return words.length ? BULLETIN_ICONS.filter((i) => { const hay = fold(`${i.label} ${i.keywords} ${i.name}`); return words.every((w) => hay.includes(w)); }) : BULLETIN_ICONS;
  }, [q]);
  const groups = useMemo(() => BULLETIN_ICON_GROUPS.map((g) => ({ g, items: matched.filter((i) => i.group === g) })).filter((x) => x.items.length), [matched]);

  const pick = (name: string) => { onChange(name); setOpen(false); setQ(""); triggerRef.current?.focus(); };
  const shown = BULLETIN_ICONS.find((i) => i.name === (hover || value));

  return (
    <div ref={boxRef} className="relative">
      <button ref={triggerRef} type="button" aria-labelledby={labelledBy} aria-haspopup="dialog" aria-expanded={open} onClick={() => { setOpen((o) => !o); setQ(""); }}
        className={`${input} mt-1 flex h-10 items-center gap-2 text-left hover:border-ink`}>
        <span className="flex h-7 w-7 shrink-0 items-center justify-center bg-ink text-paper"><BulletinIcon name={value} className="h-5 w-5" /></span>
        <span className="min-w-0 flex-1 truncate">{cur ? cur.label : "Tin tức (mặc định)"}</span>
        <svg viewBox="0 0 24 24" className={`h-4 w-4 shrink-0 text-[var(--muted)] transition-transform ${open ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
      </button>

      {open && (
        <div ref={panelRef} role="dialog" aria-label="Chọn icon" className="absolute inset-x-0 z-30 mt-1 border border-ink bg-paper shadow-lg md:left-auto md:right-0 md:w-[23rem]">
          <div className="border-b border-rule p-2">
            <input ref={searchRef} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Tìm trong ${BULLETIN_ICONS.length} icon… (VD: tòa án, lịch, cờ)`} aria-label="Tìm icon"
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (matched[0]) pick(matched[0].name); } }}
              className={`${input} h-9`} />
          </div>
          <div className="max-h-72 overflow-y-auto p-2">
            {groups.length === 0 && <p className="px-1 py-6 text-center text-sm text-[var(--muted)]">Không có icon nào khớp “{q}”.</p>}
            {groups.map(({ g, items }) => (
              <section key={g} className="mb-3 last:mb-0">
                <h4 className="mb-1 font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--muted)]">{g}</h4>
                <div className="grid grid-cols-8 gap-1">
                  {items.map((ic) => {
                    const on = ic.name === value;
                    return (
                      <button key={ic.name} type="button" title={ic.label} aria-label={ic.label} aria-pressed={on} onClick={() => pick(ic.name)}
                        onMouseEnter={() => setHover(ic.name)} onMouseLeave={() => setHover("")} onFocus={() => setHover(ic.name)} onBlur={() => setHover("")}
                        className={`flex h-9 w-full items-center justify-center border ${on ? "border-ink bg-ink text-paper" : "border-transparent hover:border-[var(--line)] hover:bg-[var(--page)] focus-visible:border-ink focus-visible:outline-none"}`}>
                        <BulletinIcon name={ic.name} className="h-5 w-5" />
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
          <div className="flex items-center gap-2 border-t border-rule bg-[var(--page)] px-3 py-1.5 text-xs">
            {shown ? <><BulletinIcon name={shown.name} className="h-4 w-4 shrink-0" /><span className="truncate font-semibold">{shown.label}</span><span className="ml-auto shrink-0 text-[var(--muted)]">{hover ? "bấm để chọn" : "đang chọn"}</span></> : <span className="text-[var(--muted)]">Chưa chọn icon</span>}
          </div>
        </div>
      )}
    </div>
  );
}

/** Quản trị danh mục của trang Bản tin hoạt động (menu bên trái trang /ban-tin).
 *  Danh mục hiển thị dạng thẻ; thêm/sửa mở trong ngăn kéo bên phải để vẫn thấy danh sách phía sau. */
export default function BulletinCategoriesPage() {
  const { key: adminKey } = useAdminKey();
  const { confirm, toast } = useDialog();
  const [items, setItems] = useState<Cat[]>([]);
  const paging = usePaging(items, [15, 30]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);
  const [keyTouched, setKeyTouched] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [moving, setMoving] = useState(false);

  const call = useCallback(
    async (method: string, body?: unknown) => {
      const r = await fetch("/api/admin/bulletin/categories", { method, headers: { "x-admin-key": adminKey, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Có lỗi xảy ra.");
      return d;
    },
    [adminKey],
  );

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/admin/bulletin/categories", { headers: { "x-admin-key": adminKey } });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error);
      setItems(d.items);
    } catch (e) {
      toast.error((e as Error).message || "Không tải được danh mục.");
    } finally {
      setLoading(false);
    }
  }, [adminKey, toast]);

  useEffect(() => {
    load();
  }, [load]);

  const openForm = (f: Form, touched: boolean) => { setKeyTouched(touched); setForm(f); setDrawer(true); };
  const closeForm = useCallback(() => setDrawer(false), []);

  const save = async () => {
    if (!form) return;
    if (!form.label.trim()) return toast.error("Hãy nhập tên danh mục.");
    setSaving(true);
    try {
      const payload = { label: form.label, description: form.description, icon: form.icon, columns: form.columns, order: form.order === "" ? undefined : Number(form.order) };
      if (form.id) await call("PATCH", { id: form.id, ...payload });
      else await call("POST", { ...payload, key: form.key || form.label });
      toast.success(form.id ? "Đã lưu danh mục." : "Đã thêm danh mục.");
      setDrawer(false);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  /** Bật/tắt hiển thị: cập nhật ngay trên màn hình, lỗi thì hoàn lại. */
  const toggle = async (c: Cat) => {
    const before = items;
    setItems((l) => l.map((x) => (x._id === c._id ? { ...x, active: !c.active } : x)));
    try {
      await call("PATCH", { id: c._id, active: !c.active });
    } catch (e) {
      setItems(before);
      toast.error((e as Error).message);
    }
  };

  const remove = async (c: Cat) => {
    if (!(await confirm({ title: `Xóa danh mục "${c.label}"?`, message: c.cardCount ? `Danh mục đang có ${c.cardCount} card. Không thể hoàn tác.` : "Không thể hoàn tác.", tone: "danger", confirmText: "Xóa danh mục" }))) return;
    try {
      await call("DELETE", { id: c._id });
      toast.success("Đã xóa danh mục.");
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  /** Đưa danh mục lên/xuống một bậc bằng cách đổi số thứ tự với danh mục liền kề (cập nhật ngay trên màn hình, lỗi thì tải lại). */
  const move = async (c: Cat, dir: -1 | 1) => {
    const i = items.findIndex((x) => x._id === c._id);
    const n = items[i + dir];
    if (!n || moving) return;
    const newC = n.order === c.order ? n.order + dir : n.order; // hai bên trùng số thì lệch 1 để chắc chắn đổi được
    const newN = c.order;
    setMoving(true);
    setItems((l) => {
      const idx = new Map(l.map((x, k) => [x._id, k]));
      return l.map((x) => (x._id === c._id ? { ...x, order: newC } : x._id === n._id ? { ...x, order: newN } : x)).sort((a, b) => a.order - b.order || idx.get(a._id)! - idx.get(b._id)!);
    });
    try {
      await Promise.all([call("PATCH", { id: c._id, order: newC }), call("PATCH", { id: n._id, order: newN })]);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      await load();
      setMoving(false);
    }
  };

  const edit = (c: Cat) => openForm({ id: c._id, label: c.label, key: c.key, description: c.description || "", icon: c.icon, columns: c.columns, order: String(c.order) }, true);
  const activeCount = items.filter((c) => c.active).length;
  const cardTotal = items.reduce((n, c) => n + (c.cardCount || 0), 0);

  return (
    <main className="w-full space-y-4">
      {/* Tiêu đề trang đã hiện ở thanh trên cùng của khu quản trị nên không lặp lại ở đây */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div>
          {!loading && <p className="mt-1 text-sm"><b>{items.length}</b> danh mục · <b>{activeCount}</b> đang hiện · <b>{cardTotal}</b> card</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/ban-tin" target="_blank" className={btnGhost}>Xem trang bản tin ↗</Link>
          <button type="button" className={btnPrimary} onClick={() => openForm({ ...EMPTY }, false)}>+ Thêm danh mục</button>
        </div>
      </div>

      {loading ? (
        <ul aria-busy className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <li key={i} className="h-44 animate-pulse border border-rule bg-[var(--page)]" />)}
        </ul>
      ) : items.length === 0 ? (
        <div className="border border-dashed border-neutral-400 px-6 py-16 text-center">
          <p className="font-serif text-lg font-black">Chưa có danh mục nào</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--muted)]">Tạo danh mục đầu tiên để chia nội dung bản tin thành từng mục (Hoạt động, Thông báo…).</p>
          <button type="button" className={`${btnPrimary} mt-5`} onClick={() => openForm({ ...EMPTY }, false)}>+ Thêm danh mục</button>
        </div>
      ) : (
        <section className="border border-ink bg-paper" aria-label="Danh sách danh mục bản tin">
          {/* Tiêu đề cột (chỉ hiện trên màn hình rộng) */}
          <div className={`hidden items-center gap-4 border-b border-rule bg-[var(--page)]/60 px-4 py-2 text-xs font-semibold text-[var(--muted)] ${COLS}`}>
            <span>Thứ tự</span><span>Danh mục</span><span>Bố cục</span><span>Card</span><span>Hiển thị</span><span className="text-right">Thao tác</span>
          </div>

          <ul className="divide-y divide-rule">
            {paging.pageItems.map((c) => {
              const gi = items.findIndex((x) => x._id === c._id); // vị trí trong toàn bộ danh sách (không phải trong trang)
              return (
                <li key={c._id} className={`grid items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-[var(--page)]/50 ${COLS} ${c.active ? "" : "bg-[var(--page)]/40"}`}>
                  {/* Thứ tự + mũi tên */}
                  <div className="flex items-center gap-1.5">
                    <span className="w-7 text-right font-mono text-sm font-bold tabular-nums">{c.order}</span>
                    <span className="inline-flex flex-col">
                      <button type="button" onClick={() => move(c, -1)} disabled={gi <= 0 || moving} aria-label={`Đưa ${c.label} lên`} title="Đưa lên" className="flex h-[18px] w-6 items-center justify-center text-[10px] leading-none text-[var(--muted)] transition-colors hover:bg-ink hover:text-paper disabled:pointer-events-none disabled:opacity-25">▲</button>
                      <button type="button" onClick={() => move(c, 1)} disabled={gi >= items.length - 1 || moving} aria-label={`Đưa ${c.label} xuống`} title="Đưa xuống" className="flex h-[18px] w-6 items-center justify-center text-[10px] leading-none text-[var(--muted)] transition-colors hover:bg-ink hover:text-paper disabled:pointer-events-none disabled:opacity-25">▼</button>
                    </span>
                  </div>

                  {/* Tên + đường dẫn + mô tả */}
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center text-paper ${c.active ? "bg-ink" : "bg-neutral-400"}`}><BulletinIcon name={boardIcon(c.key, c.icon)} className="h-5 w-5" /></span>
                    <div className="min-w-0">
                      <p className={`truncate font-serif text-base font-black leading-tight ${c.active ? "" : "text-[var(--muted)]"}`}>{c.label}</p>
                      <p className="mt-0.5 truncate text-xs text-[var(--muted)]"><span className="font-mono">/{c.key}</span>{c.description ? <> · {c.description}</> : null}</p>
                    </div>
                  </div>

                  {/* Bố cục */}
                  <p className="text-sm">
                    <span className="mr-1.5 text-xs text-[var(--muted)] lg:hidden">Bố cục:</span>
                    {c.layoutMode === "custom" ? <span className="inline-block bg-ink px-1.5 py-0.5 text-xs font-semibold text-paper">Tùy chỉnh</span> : <span>{c.columns === 1 ? "1 cột lớn" : `${c.columns} cột`} <span className="text-xs text-[var(--muted)]">tự động</span></span>}
                  </p>

                  {/* Số card */}
                  <p className="text-sm">
                    <span className="mr-1.5 text-xs text-[var(--muted)] lg:hidden">Card:</span>
                    <Link href={`/admin/ban-tin/card?category=${c.key}`} className={`font-semibold underline underline-offset-2 hover:text-accent ${c.cardCount ? "" : "text-[var(--muted)]"}`} title="Xem và thêm card của danh mục này">{c.cardCount} card</Link>
                  </p>

                  {/* Hiện / Ẩn: hai nút rõ chữ, đổi ngay */}
                  <div role="group" aria-label={`Hiển thị danh mục ${c.label}`} className="inline-flex w-fit">
                    <button type="button" aria-pressed={c.active} onClick={() => !c.active && toggle(c)} className={`h-8 border px-3 text-[13px] font-semibold transition-colors ${c.active ? "border-ink bg-ink text-paper" : "border-neutral-300 bg-white text-[var(--muted)] hover:border-ink hover:text-ink"}`}>Hiện</button>
                    <button type="button" aria-pressed={!c.active} onClick={() => c.active && toggle(c)} className={`-ml-px h-8 border px-3 text-[13px] font-semibold transition-colors ${!c.active ? "border-neutral-500 bg-neutral-500 text-white" : "border-neutral-300 bg-white text-[var(--muted)] hover:border-ink hover:text-ink"}`}>Ẩn</button>
                  </div>

                  {/* Thao tác */}
                  <div className="flex items-center gap-1.5 lg:justify-end">
                    <Link href={`/admin/ban-tin/danh-muc/${c.key}/layout`} className={btnDark}>Bố cục</Link>
                    <button type="button" className={btnSm} onClick={() => edit(c)}>Sửa</button>
                    <button type="button" className={`${btnSm} !border-transparent text-red-700 hover:!border-red-300 hover:bg-red-50`} onClick={() => remove(c)}>Xóa</button>
                  </div>
                </li>
              );
            })}
          </ul>
          <Pagination p={paging} />
        </section>
      )}

      {/* ---------- Thêm / sửa danh mục ---------- */}
      <AdminDrawer open={drawer} onClose={closeForm} title={form?.id ? "Sửa danh mục" : "Danh mục mới"} subtitle={form?.id ? undefined : "Danh mục sẽ hiện ở thanh bên trái trang /ban-tin."}
        footer={
          <div className="flex items-center justify-end gap-2">
            <button type="button" className={btnGhost} onClick={closeForm}>Hủy</button>
            <button type="button" className={btnPrimary} disabled={saving} onClick={save}>{saving ? "Đang lưu…" : form?.id ? "Lưu thay đổi" : "Thêm danh mục"}</button>
          </div>
        }>
        {form && (
          <div className="space-y-5">
            <div>
              <label className={labelCls} htmlFor="bc-label">Tên danh mục</label>
              <input id="bc-label" className={`${input} mt-1 h-10`} value={form.label} maxLength={60} placeholder="Ví dụ: Hoạt động" autoFocus
                onChange={(e) => setForm({ ...form, label: e.target.value, key: form.id || keyTouched ? form.key : slugify(e.target.value) })} />
            </div>
            <div>
              <label className={labelCls} htmlFor="bc-key">Đường dẫn (không dấu)</label>
              <input id="bc-key" className={`${input} mt-1 h-10 font-mono disabled:bg-[var(--page)] disabled:opacity-70`} value={form.key} disabled={!!form.id} onChange={(e) => { setKeyTouched(true); setForm({ ...form, key: slugify(e.target.value) }); }} />
              {form.id && <p className="mt-1 text-xs text-[var(--muted)]">Đường dẫn không đổi được sau khi tạo.</p>}
            </div>
            <div>
              <label className={labelCls} htmlFor="bc-desc">Mô tả</label>
              <textarea id="bc-desc" rows={3} className={`${input} mt-1 py-2`} value={form.description} placeholder="Hiện ở đầu danh mục, không bắt buộc" onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div>
              <span id="bc-icon-label" className={labelCls}>Icon</span>
              <IconPicker value={form.icon} onChange={(icon) => setForm({ ...form, icon })} labelledBy="bc-icon-label" />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={labelCls} htmlFor="bc-cols">Số cột (bố cục tự động)</label>
                <select id="bc-cols" className={`${input} mt-1 h-10`} value={form.columns} onChange={(e) => setForm({ ...form, columns: Number(e.target.value) })}>
                  {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{LAYOUTS[n]}</option>)}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="bc-order">Thứ tự hiện</label>
                <input id="bc-order" type="number" className={`${input} mt-1 h-10`} value={form.order} placeholder="Tự xếp cuối" onChange={(e) => setForm({ ...form, order: e.target.value })} />
                <p className="mt-1 text-xs text-[var(--muted)]">Số nhỏ hiện trước.</p>
              </div>
            </div>
            <p className="border-l-4 border-ink bg-[var(--page)] px-3 py-2 text-xs leading-relaxed text-[var(--muted)]">Muốn tự kéo thả vị trí và kích thước từng card? Lưu danh mục rồi bấm nút “Bố cục” trên thẻ của danh mục đó.</p>
          </div>
        )}
      </AdminDrawer>
    </main>
  );
}