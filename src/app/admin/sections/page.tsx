"use client";

import Pagination, { usePaging } from "@/components/Pagination";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAdminKey } from "../AdminShell";
import { useDialog } from "../AdminDialog";
import { slugify } from "@/lib/slug";

/* ============================================================
 *  Thanh menu công khai
 *  - Cột trái  "Cố định"   : các trang hệ thống gắn sẵn trong code (site.nav). Bật/ẩn được (trừ mục locked),
 *                            mục mới thêm vào site.nav tự xuất hiện ở đây.
 *  - Cột phải  "Linh hoạt" : chuyên mục do quản trị tạo, ẩn/hiện, đổi thứ tự, sửa, xóa.
 *  Trên thanh menu thật, nhóm cố định đứng trước, nhóm linh hoạt đứng sau.
 *  - Ô "Trang chính" : chọn trang khách thấy khi mở "/" (bất kỳ mục nào, hoặc trang chào logo + tên tòa án).
 *                      Ẩn hết mọi mục thì "/" tự hiện trang chào.
 * ============================================================ */

type FixedItem = { key: string; label: string; href: string; locked: boolean; hidden: boolean };
/** Trang khách thực sự thấy khi mở "/" (do máy chủ tính). target = lựa chọn đã lưu: auto | welcome | <key cố định> | section:<key> */
type HomeInfo = { kind: "welcome"; target: string } | { kind: "page"; target: string; href: string; label: string };

type Section = {
  _id: string;
  key: string;
  label: string;
  description: string;
  order: number;
  active: boolean;
  postingCount: number;
};

/* ---------- Biểu tượng ---------- */
type Ip = React.SVGProps<SVGSVGElement>;
const Svg = ({ children, sw = 1.8, ...p }: Ip & { sw?: number }) => (
  <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={sw} aria-hidden {...p}>{children}</svg>
);
const IconPlus = (p: Ip) => <Svg sw={2} {...p}><path d="M10 4.5v11M4.5 10h11" strokeLinecap="round" /></Svg>;
const IconPencil = (p: Ip) => <Svg {...p}><path d="M13.5 3.5 16.5 6.5 7 16H4v-3l9.5-9.5Z" strokeLinejoin="round" /></Svg>;
const IconTrash = (p: Ip) => <Svg {...p}><path d="M4.5 6h11M8 6V4.5h4V6M6 6l.6 10a1 1 0 0 0 1 .95h4.8a1 1 0 0 0 1-.95L14 6" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const IconArrowUp = (p: Ip) => <Svg sw={2} {...p}><path d="M10 15V5M5 9l5-5 5 5" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const IconExternal = (p: Ip) => <Svg sw={1.6} {...p}><path d="M8 12 16 4M9.5 4H16v6.5M15 11v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const IconLock = (p: Ip) => <Svg {...p}><rect x="4.5" y="9" width="11" height="7.5" rx="1" /><path d="M7 9V6.5a3 3 0 0 1 6 0V9" strokeLinecap="round" /></Svg>;
const IconHome = (p: Ip) => <Svg {...p}><path d="M3.5 9.5 10 4l6.5 5.5M5 8.5V16h10V8.5M8.5 16v-4h3v4" strokeLinecap="round" strokeLinejoin="round" /></Svg>;
const IconLayout = (p: Ip) => <Svg {...p}><rect x="3.5" y="3.5" width="13" height="13" rx="1" /><path d="M3.5 8h13M8 8v8.5" /></Svg>;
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
  "inline-flex min-h-[40px] items-center gap-2 bg-[var(--brand)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-dark)] disabled:cursor-not-allowed disabled:opacity-40";
const btnGhost =
  "inline-flex min-h-[40px] items-center gap-2 border border-[var(--line)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--page)]";
const fieldFocus = "focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20";
const input = `h-10 w-full border border-[var(--line)] bg-paper px-3 text-sm transition-colors ${fieldFocus}`;
const labelCls = "block text-sm font-semibold text-[var(--ink)]";
const hintCls = "mt-1 text-xs text-[var(--muted)]";
const iconBtn = "flex h-9 w-9 items-center justify-center text-[var(--muted)] transition-colors hover:bg-[var(--page)] hover:text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-30";
const URL_PREFIX = "/danh-muc/";

/** Công tắc bật/tắt hiển thị trên menu */
function Switch({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 border border-ink transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${checked ? "bg-ink" : "bg-paper"}`}
    >
      <span className={`absolute top-[3px] h-4 w-4 transition-all ${checked ? "left-6 bg-paper" : "left-0.5 bg-ink"}`} />
    </button>
  );
}

/** Ô menu xem trước — giống thanh menu công khai */
function MenuCell({ label, muted }: { label: string; muted?: boolean }) {
  return (
    <li className={`whitespace-nowrap border-r border-ink px-4 py-2.5 font-mono text-xs uppercase tracking-widest last:border-r-0 ${muted ? "text-neutral-500" : ""}`}>
      {label}
    </li>
  );
}

export default function SectionsPage() {
  const { key } = useAdminKey();
  const { confirm, toast } = useDialog();
  const [items, setItems] = useState<Section[]>([]);
  const [fixed, setFixed] = useState<FixedItem[]>([]);
  const [fixedBusy, setFixedBusy] = useState<string | null>(null);
  const [home, setHome] = useState<HomeInfo | null>(null);
  const [homeBusy, setHomeBusy] = useState(false);
  const paging = usePaging(items, [7]);
  const { pageItems, start: pageStart } = paging;
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [adding, setAdding] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [customKey, setCustomKey] = useState(false);
  const [newKey, setNewKey] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLabel, setEditLabel] = useState("");
  const [editDesc, setEditDesc] = useState("");

  const headers = { "x-admin-key": key, "Content-Type": "application/json" };

  async function api(method: "POST" | "PATCH" | "DELETE", body: unknown, fallback: string) {
    const r = await fetch("/api/admin/sections", { method, headers, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || fallback);
    return d;
  }

  // Lần đầu hiện vòng xoay; các lần làm mới sau chạy ngầm để danh sách không bị nháy hay đóng ô đang sửa.
  async function load(initial = false) {
    if (initial) setLoading(true);
    try {
      const r = await fetch("/api/admin/sections", { headers: { "x-admin-key": key } });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Không tải được danh sách chuyên mục.");
      setItems(d.items);
      const rf = await fetch("/api/admin/nav", { headers: { "x-admin-key": key } });
      const df = await rf.json();
      if (!rf.ok) throw new Error(df.error || "Không tải được các mục cố định.");
      setFixed(df.items);
      if (df.home) setHome(df.home);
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

  // Đường dẫn của chuyên mục mới: tự tạo từ tên, hoặc do người dùng tự nhập
  const effectiveKey = slugify(customKey ? newKey : newLabel);
  const keyTaken = effectiveKey !== "" && items.some((s) => s.key === effectiveKey);
  const canCreate = newLabel.trim() !== "" && effectiveKey !== "" && !keyTaken;

  // Giá trị đang chọn trong ô chọn: nếu lựa chọn đã lưu không còn trong danh sách (vd chuyên mục đã xóa) thì coi là "tự động"
  const homeOptions = useMemo(() => new Set(["auto", "welcome", ...fixed.map((n) => n.key), ...items.filter((s) => s.active).map((s) => `section:${s.key}`)]), [fixed, items]);
  const homeValue = home && homeOptions.has(home.target) ? home.target : "auto";
  const homeHref = home?.kind === "page" ? home.href : null;
  const menuEmpty = !loading && fixed.length > 0 && fixed.every((n) => n.hidden) && items.every((s) => !s.active);

  const shownFixed = useMemo(() => fixed.filter((n) => !n.hidden), [fixed]);
  const hiddenFixed = useMemo(() => fixed.filter((n) => n.hidden), [fixed]);

  async function toggleFixed(n: FixedItem, hidden: boolean) {
    setFixedBusy(n.key);
    setFixed((l) => l.map((x) => (x.key === n.key ? { ...x, hidden } : x))); // cập nhật ngay, lỗi thì hoàn lại
    try {
      const r = await fetch("/api/admin/nav", { method: "PATCH", headers, body: JSON.stringify({ key: n.key, hidden }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Không cập nhật được.");
      try { sessionStorage.removeItem("nav_cache"); } catch {}
      if (d.home) setHome(d.home); // ẩn hết/hiện lại có thể đổi trang chính đang áp dụng (chế độ tự động)
      toast.success(hidden ? `Đã ẩn "${n.label}" khỏi menu.` : `Đã hiện "${n.label}" trên menu.`);
    } catch (err) {
      setFixed((l) => l.map((x) => (x.key === n.key ? { ...x, hidden: !hidden } : x)));
      toast.error((err as Error).message);
    } finally {
      setFixedBusy(null);
    }
  }

  async function changeHome(value: string) {
    setHomeBusy(true);
    try {
      const r = await fetch("/api/admin/nav", { method: "PATCH", headers, body: JSON.stringify({ home: value }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Không đổi được trang chính.");
      if (d.home) setHome(d.home);
      toast.success(value === "welcome" ? "Đã chọn Trang chào làm trang chính." : value === "auto" ? "Trang chính: tự động theo menu." : "Đã đổi trang chính.");
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setHomeBusy(false);
    }
  }

  const menuItems = useMemo(() => items.filter((s) => s.active), [items]);
  const hiddenItems = useMemo(() => items.filter((s) => !s.active), [items]);

  function openAdd() {
    setEditingId(null);
    setAdding(true);
  }
  function closeAdd() {
    setAdding(false);
    setNewLabel("");
    setNewDesc("");
    setCustomKey(false);
    setNewKey("");
  }

  async function createSection(e: React.FormEvent) {
    e.preventDefault();
    if (!canCreate) return;
    setCreating(true);
    setError("");
    try {
      await api("POST", { label: newLabel, key: effectiveKey, description: newDesc }, "Không tạo được chuyên mục.");
      toast.success(`Đã tạo chuyên mục "${newLabel}".`);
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
      toast.success("Đã cập nhật chuyên mục.");
      return true;
    } catch (err) {
      toast.error((err as Error).message);
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function remove(s: Section) {
    const hasPosts = s.postingCount > 0;
    const ok = await confirm({
      title: hasPosts ? `Xóa chuyên mục "${s.label}" và ${s.postingCount} bài đăng?` : `Xóa chuyên mục "${s.label}"?`,
      message: hasPosts
        ? `Chuyên mục đang có ${s.postingCount} bài đăng. Xóa chuyên mục sẽ xóa luôn các bài này và không thể khôi phục.`
        : "Chuyên mục sẽ bị xóa khỏi thanh menu công khai.",
      tone: "danger",
      confirmText: hasPosts ? `Xóa cả ${s.postingCount} bài` : "Xóa chuyên mục",
    });
    if (!ok) return;
    setBusyId(s._id);
    setError("");
    try {
      await api("DELETE", { id: s._id, cascade: true }, "Không xóa được.");
      await load();
      toast.success(`Đã xóa chuyên mục "${s.label}".`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  function startEdit(s: Section) {
    setAdding(false);
    setEditingId(s._id);
    setEditLabel(s.label);
    setEditDesc(s.description || "");
  }

  async function saveEdit(id: string) {
    if (await patch(id, { label: editLabel, description: editDesc })) setEditingId(null);
  }

  // Đổi chỗ hai chuyên mục liền kề: gửi cả hai cập nhật cùng lúc rồi làm mới một lần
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

  return (
    <main className="max-w-6xl space-y-5">
      {error && (
        <p role="alert" className="border border-red-300 bg-red-50 p-3.5 text-sm text-red-800">
          {error}
        </p>
      )}

      {/* ================= Xem trước thanh menu: hai nhóm ================= */}
      <section aria-label="Xem trước thanh menu">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <h2 className="font-serif text-lg font-black">Thanh menu trên trang công khai</h2>
          <p className="flex items-center gap-3 text-xs text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5"><IconLock className="h-3.5 w-3.5" /> Cố định</span>
            <span className="inline-flex items-center gap-1.5"><i className="h-2 w-2 bg-accent" /> Linh hoạt</span>
          </p>
        </div>
        <div className="overflow-x-auto">
          <div className="flex w-max min-w-full border border-ink bg-paper">
            {/* Nhóm cố định */}
            <div className="flex shrink-0 flex-col border-r-[3px] border-ink bg-[var(--page)]">
              <span className="flex items-center gap-1.5 px-4 pt-2 font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-[var(--muted)]">
                <IconLock className="h-3 w-3" /> Cố định
              </span>
              <ul className="flex border-t border-ink/20 border-l border-l-transparent">
                {shownFixed.map((n) => <MenuCell key={n.key} label={n.label} muted />)}
                {!loading && shownFixed.length === 0 && <li className="px-4 py-2.5 text-xs italic text-[var(--muted)]">Đã ẩn hết</li>}
              </ul>
            </div>
            {/* Nhóm linh hoạt */}
            <div className="flex flex-1 flex-col">
              <span className="flex items-center gap-1.5 px-4 pt-2 font-mono text-[9px] font-bold uppercase tracking-[0.2em] text-accent">
                <i className="h-1.5 w-1.5 bg-accent" /> Linh hoạt · bạn sắp xếp
              </span>
              <ul className="flex flex-1 border-t border-ink/20">
                {menuItems.map((s) => <MenuCell key={s._id} label={s.label} />)}
                {!loading && menuItems.length === 0 && (
                  <li className="px-4 py-2.5 text-xs italic text-[var(--muted)]">Chưa có mục linh hoạt nào đang hiện</li>
                )}
                {!adding && (
                  <li className="flex items-center px-2">
                    <button type="button" onClick={openAdd} className="flex h-8 items-center gap-1 border border-dashed border-ink/50 px-2.5 font-mono text-[11px] uppercase tracking-wider text-[var(--muted)] transition-colors hover:border-ink hover:text-[var(--ink)]">
                      <IconPlus className="h-3 w-3" /> Thêm
                    </button>
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>
        {(hiddenItems.length > 0 || hiddenFixed.length > 0) && (
          <p className="mt-1.5 text-xs text-[var(--muted)]">Đang ẩn khỏi menu: {[...hiddenFixed, ...hiddenItems].map((s) => s.label).join(", ")}.</p>
        )}
        {menuEmpty && (
          <p className="mt-1.5 border-l-4 border-accent bg-[var(--page)] px-3 py-2 text-xs text-[var(--ink)]">
            Menu đang trống. Khi mở cổng thông tin, khách sẽ thấy <strong>trang chào</strong> (logo + tên tòa án) nếu trang chính để &ldquo;Tự động&rdquo; hoặc &ldquo;Trang chào&rdquo;.
          </p>
        )}
      </section>

      {/* ================= Trang chính ================= */}
      <section aria-label="Trang chính" className="border border-[var(--line)] border-t-4 border-t-accent bg-paper">
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4 px-4 py-4 sm:px-5">
          <div className="min-w-0 flex-1 basis-72">
            <h3 className="flex items-center gap-2 font-serif text-lg font-black"><IconHome className="h-4 w-4" /> Trang chính</h3>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              Trang khách thấy đầu tiên khi mở địa chỉ cổng thông tin (<span className="font-mono text-[var(--ink)]">/</span>). Chọn bất kỳ mục nào làm trang chính — không bắt buộc là Lịch xét xử — hoặc chọn trang chào có logo và tên tòa án.
            </p>
          </div>
          <div className="w-full sm:w-96">
            <label htmlFor="home-target" className={labelCls}>Trang chính đang chọn</label>
            <select
              id="home-target"
              value={homeValue}
              disabled={homeBusy || !home}
              onChange={(e) => changeHome(e.target.value)}
              className={`${input} mt-1.5 cursor-pointer`}
            >
              <option value="auto">Tự động — mục đầu tiên đang hiện trên menu</option>
              <option value="welcome">Trang chào (logo + tên tòa án)</option>
              {fixed.length > 0 && (
                <optgroup label="Mục cố định">
                  {fixed.map((n) => <option key={n.key} value={n.key}>{n.label}{n.hidden ? " (đang ẩn khỏi menu)" : ""}</option>)}
                </optgroup>
              )}
              {menuItems.length > 0 && (
                <optgroup label="Chuyên mục linh hoạt">
                  {menuItems.map((s) => <option key={s._id} value={`section:${s.key}`}>{s.label}</option>)}
                </optgroup>
              )}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-[var(--line)] bg-[var(--page)]/60 px-4 py-2.5 text-xs sm:px-5">
          <span className="text-[var(--muted)]">
            Khách đang thấy khi mở trang chủ:{" "}
            <strong className="font-semibold text-[var(--ink)]">
              {!home ? "…" : home.kind === "welcome" ? "Trang chào" : `${home.label} (${home.href})`}
            </strong>
          </span>
          <a href="/trang-chao" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:underline">
            Xem trang chào <IconExternal className="h-3 w-3" />
          </a>
          <a href="/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:underline">
            Mở trang chủ <IconExternal className="h-3 w-3" />
          </a>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-12">
        {/* ================= Cột trái: CỐ ĐỊNH ================= */}
        <aside className="order-2 lg:order-1 lg:col-span-4">
          <section className="border border-[var(--line)] border-t-4 border-t-ink bg-paper lg:sticky lg:top-20" aria-label="Mục cố định">
            <div className="border-b border-[var(--line)] px-4 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 font-serif text-lg font-black"><IconLock className="h-4 w-4" /> Cố định</h3>
                <span className="font-mono text-xs text-[var(--muted)]">{shownFixed.length}/{fixed.length} đang hiện</span>
              </div>
            </div>
            <ul className="divide-y divide-[var(--page)]">
              {fixed.map((n, i) => (
                <li key={n.key} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-6 shrink-0 font-mono text-xs text-[var(--muted)]">{String(i + 1).padStart(2, "0")}</span>
                  <div className={`min-w-0 flex-1 ${n.hidden ? "opacity-55" : ""}`}>
                    <p className="flex items-center gap-2">
                      <span className="truncate text-sm font-semibold">{n.label}</span>
                      {n.hidden && <span className="shrink-0 border border-neutral-400 px-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500">Ẩn</span>}
                      {homeHref === n.href && <span className="shrink-0 bg-ink px-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-paper">Trang chính</span>}
                    </p>
                    <p className="font-mono text-xs text-[var(--muted)]">{n.href}</p>
                  </div>
                  <a href={n.href} target="_blank" rel="noreferrer" aria-label={`Mở trang ${n.label}`} title="Mở trang" className="flex h-8 w-8 shrink-0 items-center justify-center text-[var(--muted)] hover:bg-[var(--page)] hover:text-[var(--ink)]">
                    <IconExternal className="h-4 w-4" />
                  </a>
                  {n.locked ? (
                    <span title="Mục bắt buộc, không ẩn được" className="flex h-6 w-11 shrink-0 items-center justify-center text-[var(--muted)]"><IconLock className="h-4 w-4" /></span>
                  ) : (
                    <Switch checked={!n.hidden} disabled={fixedBusy === n.key} label={n.hidden ? `Hiện "${n.label}" trên menu` : `Ẩn "${n.label}" khỏi menu`} onChange={(v) => toggleFixed(n, !v)} />
                  )}
                </li>
              ))}
            </ul>
            <p className="border-t border-[var(--line)] bg-[var(--page)]/60 px-4 py-2.5 text-xs text-[var(--muted)]">
              Thêm mục cố định mới: thêm một dòng vào <span className="font-mono text-[var(--ink)]">nav</span> trong <span className="font-mono text-[var(--ink)]">src/config/site.ts</span>, mục sẽ tự hiện ở đây để bạn bật/ẩn. Thêm <span className="font-mono text-[var(--ink)]">locked: true</span> nếu muốn mục không ẩn được (mặc định mọi mục đều ẩn được).
            </p>
          </section>
        </aside>

        {/* ================= Cột phải: LINH HOẠT ================= */}
        <section className="order-1 border border-[var(--line)] border-t-4 border-t-accent bg-paper lg:order-2 lg:col-span-8" aria-label="Chuyên mục linh hoạt">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3.5 sm:px-5">
            <div>
              <h3 className="flex items-center gap-2 font-serif text-lg font-black"><i className="h-2.5 w-2.5 bg-accent" /> Linh hoạt</h3>
              <p className="mt-0.5 text-xs text-[var(--muted)]">
                <strong className="font-semibold text-[var(--ink)]">{items.length}</strong> chuyên mục · {menuItems.length} đang hiện trên menu · dùng mũi tên để đổi thứ tự
              </p>
            </div>
            {!adding && (
              <button type="button" onClick={openAdd} className={btnPrimary}>
                <IconPlus className="h-4 w-4" /> Thêm chuyên mục
              </button>
            )}
          </div>

          {/* ---------- Thêm chuyên mục mới ---------- */}
          {adding && (
            <form onSubmit={createSection} className="space-y-5 border-b border-[var(--line)] bg-[var(--page)]/50 px-4 py-5 sm:px-5">
              <p className="font-serif text-lg font-black">Chuyên mục mới</p>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor="new-label" className={labelCls}>Tên chuyên mục</label>
                  <input id="new-label" value={newLabel} onChange={(e) => setNewLabel(e.target.value)} placeholder="Thông báo" autoFocus required className={`${input} mt-1.5`} />
                  <p className={hintCls}>Tên này hiện trên thanh menu công khai.</p>
                </div>
                <div>
                  <label htmlFor="new-desc" className={labelCls}>
                    Mô tả ngắn <span className="font-normal text-[var(--muted)]">(tùy chọn)</span>
                  </label>
                  <input id="new-desc" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} maxLength={200} placeholder="Các thông báo chung của tòa án" className={`${input} mt-1.5`} />
                  <p className={hintCls}>Hiện dưới tên chuyên mục ở đầu trang riêng.</p>
                </div>
              </div>

              <div>
                <p className={labelCls}>Đường dẫn trang</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {customKey ? (
                    <div className="flex min-w-0 flex-1 basis-72 items-center border border-[var(--line)] bg-paper focus-within:border-[var(--brand)] focus-within:ring-2 focus-within:ring-[var(--brand)]/20">
                      <span className="shrink-0 border-r border-[var(--line)] bg-[var(--page)] px-3 py-2.5 font-mono text-sm text-[var(--muted)]">{URL_PREFIX}</span>
                      <input value={newKey} onChange={(e) => setNewKey(e.target.value)} aria-label="Đường dẫn trang" maxLength={40} spellCheck={false} className="h-10 min-w-0 flex-1 bg-transparent px-3 font-mono text-sm focus:outline-none" />
                    </div>
                  ) : (
                    <p className="min-w-0 flex-1 basis-72 break-all border border-dashed border-[var(--line)] bg-paper px-3 py-2.5 font-mono text-sm">
                      <span className="text-[var(--muted)]">{URL_PREFIX}</span>
                      {effectiveKey || <span className="text-[var(--muted)]">tự tạo từ tên</span>}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      if (!customKey) setNewKey(slugify(newLabel));
                      setCustomKey((v) => !v);
                    }}
                    className={btnGhost}
                  >
                    {customKey ? "Tự tạo từ tên" : "Tự đặt đường dẫn"}
                  </button>
                </div>
                {keyTaken ? (
                  <p role="alert" className="mt-1.5 text-xs font-semibold text-red-700">
                    Đường dẫn &ldquo;{effectiveKey}&rdquo; đã có chuyên mục khác dùng. Hãy đổi tên hoặc tự đặt đường dẫn khác.
                  </p>
                ) : customKey && newKey.trim() !== "" && effectiveKey === "" ? (
                  <p role="alert" className="mt-1.5 text-xs font-semibold text-red-700">Đường dẫn chỉ gồm chữ không dấu, số và dấu gạch ngang.</p>
                ) : (
                  <p className={hintCls}>Sau khi tạo không đổi được, để các liên kết đã chia sẻ không bị hỏng.</p>
                )}
              </div>

              <div className="border border-dashed border-[var(--line)] bg-[var(--page)] px-4 py-3">
                <p className="text-xs font-semibold text-[var(--muted)]">Xem trước trên thanh menu</p>
                <ul className="mt-1.5 flex w-max border border-ink bg-paper">
                  <MenuCell label={newLabel.trim() || "Tên chuyên mục"} />
                </ul>
              </div>

              <div className="flex flex-wrap gap-2">
                <button className={btnPrimary} disabled={creating || !canCreate}>
                  {creating ? <IconSpinner className="h-4 w-4 animate-spin" /> : <IconPlus className="h-4 w-4" />}
                  Thêm chuyên mục
                </button>
                <button type="button" onClick={closeAdd} className={btnGhost}>Hủy</button>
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
                {pageItems.map((s, j) => {
                  const i = pageStart + j;
                  const isEditing = editingId === s._id;
                  const isBusy = busyId === s._id;
                  const inUse = s.postingCount > 0;

                  if (isEditing) {
                    return (
                      <li key={s._id} className="space-y-5 bg-[var(--page)]/50 px-4 py-5 sm:px-5">
                        <div className="flex flex-wrap items-center gap-3">
                          <span className="bg-[var(--page)] px-2 py-1 font-mono text-xs font-bold">{URL_PREFIX}{s.key}</span>
                          <p className="text-xs text-[var(--muted)]">Đường dẫn không đổi được. Muốn đổi, hãy tạo chuyên mục mới.</p>
                        </div>
                        <div className="grid gap-4 md:grid-cols-2">
                          <div>
                            <label htmlFor="edit-label" className={labelCls}>Tên chuyên mục</label>
                            <input id="edit-label" value={editLabel} onChange={(e) => setEditLabel(e.target.value)} className={`${input} mt-1.5`} autoFocus />
                          </div>
                          <div>
                            <label htmlFor="edit-desc" className={labelCls}>Mô tả ngắn</label>
                            <input id="edit-desc" value={editDesc} onChange={(e) => setEditDesc(e.target.value)} maxLength={200} className={`${input} mt-1.5`} placeholder="Không bắt buộc" />
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button onClick={() => saveEdit(s._id)} disabled={isBusy || !editLabel.trim()} className={btnPrimary}>
                            {isBusy && <IconSpinner className="h-4 w-4 animate-spin" />}
                            Lưu thay đổi
                          </button>
                          <button onClick={() => setEditingId(null)} className={btnGhost}>Hủy</button>
                        </div>
                      </li>
                    );
                  }

                  return (
                    <li key={s._id} className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3.5 transition-colors hover:bg-[var(--page)]/40 sm:px-5">
                      {/* Thứ tự */}
                      <div className="flex shrink-0 items-center gap-2">
                        <div className="flex flex-col">
                          <button
                            disabled={i === 0 || busyId !== null}
                            onClick={() => move(i, -1)}
                            aria-label={`Đưa "${s.label}" lên trên`}
                            className="p-0.5 text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-20"
                          >
                            <IconArrowUp className="h-4 w-4" />
                          </button>
                          <button
                            disabled={i === items.length - 1 || busyId !== null}
                            onClick={() => move(i, 1)}
                            aria-label={`Đưa "${s.label}" xuống dưới`}
                            className="rotate-180 p-0.5 text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-20"
                          >
                            <IconArrowUp className="h-4 w-4" />
                          </button>
                        </div>
                        <span className="w-6 font-mono text-xs text-[var(--muted)]">{String(i + 1).padStart(2, "0")}</span>
                      </div>

                      {/* Thông tin chính */}
                      <div className={`min-w-0 flex-1 basis-56 ${s.active ? "" : "opacity-55"}`}>
                        <p className="flex items-center gap-2">
                          <span className="truncate font-semibold text-[var(--ink)]">{s.label}</span>
                          {!s.active && <span className="shrink-0 border border-neutral-400 px-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-neutral-500">Ẩn</span>}
                          {homeHref === `${URL_PREFIX}${s.key}` && <span className="shrink-0 bg-ink px-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-paper">Trang chính</span>}
                        </p>
                        {s.description && <p className="mt-0.5 line-clamp-1 text-sm text-[var(--muted)]">{s.description}</p>}
                        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <span className="bg-[var(--page)] px-1.5 py-0.5 font-mono text-[var(--ink)]">{URL_PREFIX}{s.key}</span>
                          <a href={`${URL_PREFIX}${s.key}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:underline">
                            Xem trang <IconExternal className="h-3 w-3" />
                          </a>
                        </p>
                      </div>

                      {/* Số bài + công tắc */}
                      <div className="flex shrink-0 items-center gap-4">
                        <Link
                          href={`/admin/postings?section=${encodeURIComponent(s.key)}`}
                          title="Quản lý bài đăng của chuyên mục này"
                          className="inline-flex min-h-[32px] items-center border border-[var(--line)] px-2.5 text-xs font-semibold transition-colors hover:bg-[var(--page)]"
                        >
                          {s.postingCount} bài
                        </Link>
                        <Switch
                          checked={s.active}
                          disabled={isBusy}
                          label={s.active ? `Ẩn "${s.label}" khỏi menu` : `Hiện "${s.label}" trên menu`}
                          onChange={(v) => patch(s._id, { active: v })}
                        />
                      </div>

                      {/* Thao tác */}
                      <div className="flex shrink-0 items-center gap-0.5">
                        <Link href={`/admin/sections/${s.key}/layout`} title="Thiết kế layout trang chuyên mục" className={`${iconBtn} w-auto gap-1.5 px-2.5 text-xs font-semibold`}>
                          <IconLayout className="h-4 w-4" /> <span className="hidden xl:inline">Layout</span>
                        </Link>
                        <button onClick={() => startEdit(s)} disabled={isBusy} aria-label={`Sửa "${s.label}"`} title="Sửa tên và mô tả" className={iconBtn}>
                          <IconPencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => remove(s)}
                          disabled={isBusy}
                          aria-label={`Xóa "${s.label}"`}
                          title={inUse ? `Xóa chuyên mục và ${s.postingCount} bài đăng bên trong` : "Xóa chuyên mục"}
                          className={`${iconBtn} hover:!bg-red-50 hover:!text-red-600`}
                        >
                          {isBusy ? <IconSpinner className="h-4 w-4 animate-spin" /> : <IconTrash className="h-4 w-4" />}
                        </button>
                      </div>
                    </li>
                  );
                })}
                {items.length === 0 && (
                  <li className="px-5 py-10 text-center">
                    <p className="font-serif text-lg font-black">Chưa có chuyên mục linh hoạt nào</p>
                    <p className="mt-1 text-sm text-[var(--muted)]">Tạo chuyên mục đầu tiên (Niêm yết, Thông báo, Văn bản…) để hiện trên thanh menu.</p>
                    {!adding && <button type="button" onClick={openAdd} className={`${btnPrimary} mt-4`}><IconPlus className="h-4 w-4" /> Thêm chuyên mục</button>}
                  </li>
                )}
              </ul>
              <Pagination p={paging} />
            </>
          )}
        </section>
      </div>
    </main>
  );
}