"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAdminKey } from "../AdminShell";

/* ============================================================
 *  Nhật ký quản trị: ai, từ IP nào, đã làm gì, lúc nào.
 *  Ghi tự động mọi thao tác thay đổi dữ liệu và các lần bị khóa do sai mật khẩu. Giữ 400 ngày.
 *  Trình bày theo ngày; lọc theo loại thao tác, người làm, khoảng thời gian, từ khóa.
 * ============================================================ */

type Row = { _id: string; at: string; admin: string; ip: string; action: string; detail: string };
type Stat = { today: number; locksWeek: number };

// Đường dẫn API → tên dễ hiểu
const AREAS: [string, string][] = [
  ["/api/hearings/import", "Nhập lịch xét xử"],
  ["/api/hearings/imports", "Xóa đợt nhập lịch"],
  ["/api/admin/bulletin/upload", "Tải tệp bản tin"],
  ["/api/admin/bulletin/cards", "Nội dung bản tin"],
  ["/api/admin/bulletin/categories", "Danh mục bản tin"],
  ["/api/admin/bulletin/screens", "Màn hình TV"],
  ["/api/admin/postings/upload", "Tải tệp niêm yết"],
  ["/api/admin/postings", "Bài niêm yết"],
  ["/api/admin/sections", "Chuyên mục menu"],
  ["/api/admin/nav", "Ẩn/hiện mục menu cố định"],
  ["/api/admin/categories", "Loại án"],
  ["/api/admin/ticker", "Băng chữ chạy"],
];
const VERB: Record<string, { label: string; cls: string }> = {
  POST: { label: "Thêm", cls: "border-ink text-ink" },
  PATCH: { label: "Sửa", cls: "border-neutral-300 text-neutral-700" },
  PUT: { label: "Ghi đè", cls: "border-neutral-300 text-neutral-700" },
  DELETE: { label: "Xóa", cls: "border-red-300 bg-red-50 text-red-700" },
};

function parse(action: string) {
  if (action.startsWith("KHÓA")) return { verb: { label: "Khóa", cls: "border-accent bg-accent text-white" }, area: action, known: true, lock: true };
  const m = /^([A-Z]+) (\S+)$/.exec(action);
  if (!m) return { verb: { label: "Khác", cls: "border-neutral-300 text-neutral-600" }, area: action, known: false, lock: false };
  const area = AREAS.find(([p]) => m[2] === p || m[2].startsWith(p + "/"))?.[1];
  return { verb: VERB[m[1]] || { label: m[1], cls: "border-neutral-300 text-neutral-600" }, area: area || action, known: !!area, lock: false };
}

/** "::ffff:192.168.1.20" là địa chỉ IPv4 được bọc dạng IPv6; hiển thị gọn là 192.168.1.20 (bản đầy đủ nằm ở tooltip). */
const showIp = (ip: string) => (ip || "").replace(/^::ffff:/i, "") || "—";

/** Gom các thao tác GIỐNG HỆT nhau (cùng người, cùng IP, cùng việc) xảy ra liền nhau thành một dòng "×N". */
function toRuns(rows: Row[]): Row[][] {
  const out: Row[][] = [];
  for (const r of rows) {
    const last = out[out.length - 1];
    const f = last?.[0];
    if (f && f.action === r.action && f.admin === r.admin && f.ip === r.ip && (f.detail || "") === (r.detail || "")) last.push(r);
    else out.push([r]);
  }
  return out;
}

const TZ = "Asia/Ho_Chi_Minh";
const DOT: Record<string, string> = {
  Thêm: "bg-ink border-ink",
  Sửa: "bg-paper border-ink",
  "Ghi đè": "bg-paper border-ink",
  Xóa: "bg-red-600 border-red-600",
  Khóa: "bg-accent border-accent ring-4 ring-accent/20",
};
const dayKey = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: TZ }); // yyyy-mm-dd theo giờ Việt Nam
const hm = (iso: string) => new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: TZ });
function dayLabel(key: string) {
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: TZ });
  const yest = new Date(Date.now() - 86400_000).toLocaleDateString("sv-SE", { timeZone: TZ });
  if (key === today) return "Hôm nay";
  if (key === yest) return "Hôm qua";
  const [y, m, d] = key.split("-").map(Number);
  const wd = ["Chủ nhật", "Thứ hai", "Thứ ba", "Thứ tư", "Thứ năm", "Thứ sáu", "Thứ bảy"][new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${wd}, ${String(d).padStart(2, "0")}/${String(m).padStart(2, "0")}/${y}`;
}

const inputCls = "h-10 border border-neutral-300 bg-white px-3 text-sm transition-colors placeholder:text-neutral-400 focus:border-ink focus:outline-none focus:ring-2 focus:ring-ink/15";
const btnGhost = "inline-flex min-h-[38px] items-center justify-center gap-2 border border-neutral-300 bg-white px-3.5 text-sm font-semibold transition-colors hover:border-ink disabled:cursor-not-allowed disabled:opacity-40";

const TYPES: { v: string; l: string }[] = [
  { v: "", l: "Tất cả" },
  { v: "POST", l: "Thêm" },
  { v: "PATCH", l: "Sửa" },
  { v: "DELETE", l: "Xóa" },
  { v: "LOCK", l: "Bị khóa" },
];

export default function AuditPage() {
  const { key } = useAdminKey();
  const [rows, setRows] = useState<Row[]>([]);
  const [admins, setAdmins] = useState<string[]>([]);
  const [stat, setStat] = useState<Stat | null>(null);
  const [admin, setAdmin] = useState("");
  const [type, setType] = useState("");
  const [days, setDays] = useState(0);
  const [q, setQ] = useState("");
  const [qDebounced, setQDebounced] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<Set<string>>(new Set()); // các nhóm "×N" đang mở ra xem từng lần

  useEffect(() => {
    const t = setTimeout(() => { setQDebounced(q); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(async () => {
    try {
      const sp = new URLSearchParams({ page: String(page) });
      if (admin) sp.set("admin", admin);
      if (type) sp.set("type", type);
      if (days) sp.set("days", String(days));
      if (qDebounced) sp.set("q", qDebounced);
      const r = await fetch(`/api/admin/audit?${sp}`, { headers: { "x-admin-key": key } });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Không tải được nhật ký.");
      setRows(d.items); setAdmins(d.admins); setPages(d.pages); setTotal(d.total); setStat(d.stat || null); setError("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [key, page, admin, type, days, qDebounced]);

  useEffect(() => { if (key) load(); }, [load, key]);
  useEffect(() => { setOpen(new Set()); }, [page, admin, type, days, qDebounced]);

  const filtered = !!(admin || type || days || q);
  const reset = () => { setAdmin(""); setType(""); setDays(0); setQ(""); setPage(1); };

  const groups = useMemo(() => {
    const out: { key: string; rows: Row[] }[] = [];
    for (const r of rows) {
      const k = dayKey(r.at);
      const g = out[out.length - 1];
      if (g && g.key === k) g.rows.push(r); else out.push({ key: k, rows: [r] });
    }
    return out;
  }, [rows]);

  return (
    <main className="w-full space-y-4">
      {/* Tiêu đề trang đã có ở thanh trên cùng của khu quản trị, nên ở đây chỉ nói công dụng và số liệu nhanh */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        {stat && (
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
            <span>Hôm nay <b>{stat.today}</b> thao tác</span>
            {stat.locksWeek > 0 && <span className="inline-flex items-center gap-1.5 font-semibold text-accent"><i className="h-2 w-2 animate-pulse rounded-full bg-accent" />{stat.locksWeek} lần bị khóa trong 7 ngày</span>}
          </p>
        )}
      </div>

      {error && <p role="alert" className="border-l-4 border-accent bg-red-50 px-4 py-3 text-sm text-red-900">{error}</p>}

      <section className="border border-ink bg-paper" aria-label="Nhật ký thao tác">
        {/* Bộ lọc */}
        <div className="border-b border-rule px-3 py-3 sm:px-4">
          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Loại thao tác" className="flex flex-wrap">
              {TYPES.map((t, i) => {
                const on = type === t.v;
                return (
                  <button key={t.v || "all"} type="button" aria-pressed={on} onClick={() => { setType(t.v); setPage(1); }}
                    className={`relative h-10 border px-3.5 text-sm font-semibold transition-colors ${i ? "-ml-px" : ""} ${on ? "z-[1] border-ink bg-ink text-paper" : "border-neutral-300 bg-white hover:z-[1] hover:border-ink"}`}>
                    {t.l}
                  </button>
                );
              })}
            </div>
            <div className="relative min-w-[12rem] flex-1 basis-60">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo nội dung, người làm, địa chỉ IP…" aria-label="Tìm trong nhật ký" className={`${inputCls} w-full`} />
            </div>
            <select value={days} onChange={(e) => { setDays(Number(e.target.value)); setPage(1); }} aria-label="Khoảng thời gian" className={`${inputCls} w-40 cursor-pointer pr-8`}>
              <option value={0}>Mọi lúc</option><option value={1}>Hôm nay</option><option value={7}>7 ngày qua</option><option value={30}>30 ngày qua</option>
            </select>
            <select value={admin} onChange={(e) => { setAdmin(e.target.value); setPage(1); }} aria-label="Lọc theo người quản trị" className={`${inputCls} w-52 cursor-pointer pr-8`}>
              <option value="">Mọi người quản trị</option>
              {admins.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
            {filtered && <button type="button" onClick={reset} className="text-xs font-semibold underline underline-offset-2 hover:text-accent">Xóa bộ lọc</button>}
          </div>
        </div>

        {/* Danh sách theo ngày */}
        {loading ? (
          <ul aria-busy className="divide-y divide-rule">{[0, 1, 2, 3, 4, 5].map((i) => <li key={i} className="px-4 py-4"><i className="block h-3.5 w-2/5 animate-pulse bg-[var(--page)]" /></li>)}</ul>
        ) : rows.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="font-serif text-lg font-black">{filtered ? "Không có thao tác phù hợp" : "Chưa có thao tác nào được ghi"}</p>
            <p className="mt-1 text-sm text-[var(--muted)]">{filtered ? "Thử đổi hoặc xóa bộ lọc." : "Khi có người thêm, sửa hoặc xóa dữ liệu, thao tác sẽ hiện ở đây."}</p>
            {filtered && <button type="button" onClick={reset} className={`${btnGhost} mt-4`}>Xóa bộ lọc</button>}
          </div>
        ) : (
          <div>
            {groups.map((g) => (
              <div key={g.key}>
                <div className="sticky top-[68px] z-[5] flex items-center gap-3 border-b border-rule bg-[var(--page)] px-4 py-1.5 text-xs font-semibold">
                  <span>{dayLabel(g.key)}</span>
                  <span className="font-normal text-[var(--muted)]">{g.rows.length} thao tác</span>
                </div>
                <ul className="py-1">
                  {toRuns(g.rows).map((run) => {
                    const r = run[0];
                    const p = parse(r.action || "");
                    const many = run.length > 1;
                    const isOpen = open.has(r._id);
                    const oldest = run[run.length - 1];
                    return (
                      <li key={r._id} className={`grid gap-x-3 px-4 transition-colors sm:grid-cols-[6rem_1.25rem_minmax(0,1fr)_13rem] ${p.lock ? "bg-red-50" : "hover:bg-[var(--page)]/50"}`}>
                        {/* Giờ: dòng gom ×N hiện giờ mới nhất và "từ" giờ đầu tiên */}
                        <div className="pt-3.5 sm:text-right">
                          <time dateTime={r.at} className="font-mono text-xs font-semibold">{hm(r.at)}</time>
                          {many && <p className="mt-0.5 font-mono text-[10.5px] text-[var(--muted)]">từ {hm(oldest.at)}</p>}
                        </div>

                        {/* Trục thời gian */}
                        <div aria-hidden className="relative hidden sm:block">
                          <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-rule" />
                          <span className={`absolute left-1/2 top-[1.15rem] h-2.5 w-2.5 -translate-x-1/2 border-2 ${DOT[p.verb.label] || "bg-neutral-300 border-neutral-300"}`} />
                        </div>

                        {/* Nội dung */}
                        <div className="min-w-0 py-3">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <span className={`inline-flex h-[22px] items-center border px-1.5 text-[11px] font-bold ${p.verb.cls}`}>{p.verb.label}</span>
                            <p className={`min-w-0 break-words text-sm ${p.lock ? "font-bold text-accent" : "font-semibold"}`}>{p.area}</p>
                            {many && (
                              <button type="button" onClick={() => setOpen((cur) => { const n = new Set(cur); n.has(r._id) ? n.delete(r._id) : n.add(r._id); return n; })} aria-expanded={isOpen}
                                className="inline-flex h-[22px] items-center gap-1 border border-neutral-300 bg-white px-1.5 text-[11px] font-bold transition-colors hover:border-ink" title="Xem từng lần">
                                ×{run.length}
                                <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} className={`h-3 w-3 transition-transform ${isOpen ? "rotate-180" : ""}`} aria-hidden><path d="m5 8 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                              </button>
                            )}
                          </div>
                          {r.detail && <p className="mt-1 break-words text-[13px] text-[var(--muted)]">{r.detail}</p>}
                          {!p.known && !p.lock && <p className="mt-1 break-all font-mono text-[11px] text-[var(--muted)]">{r.action}</p>}
                          {many && isOpen && (
                            <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Từng lần thực hiện">
                              {run.map((x) => <li key={x._id} className="border border-rule bg-white px-1.5 py-0.5 font-mono text-[11px]">{hm(x.at)}</li>)}
                            </ul>
                          )}
                        </div>

                        {/* Người làm + IP xếp hai dòng để không bị cắt ở mép phải */}
                        <div className="flex min-w-0 items-center gap-2.5 pb-3 sm:justify-end sm:py-3">
                          <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center bg-ink font-mono text-xs font-bold uppercase text-paper">{(r.admin || "?").trim().charAt(0)}</span>
                          <div className="min-w-0 sm:min-w-[8.5rem]">
                            <p className="truncate text-sm font-semibold leading-tight">{r.admin || "—"}</p>
                            <p className="truncate font-mono text-[11px] leading-tight text-[var(--muted)]" title={`Địa chỉ IP: ${r.ip || "không rõ"}`}>{showIp(r.ip)}</p>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}

        <div className="flex items-center justify-between gap-3 border-t border-rule p-2.5">
          <button className={btnGhost} disabled={page <= 1} onClick={() => setPage(page - 1)}>← Trước</button>
          <span className="text-xs text-[var(--muted)]"><b className="text-[var(--ink)]">{total}</b> thao tác · trang {page}/{pages}</span>
          <button className={btnGhost} disabled={page >= pages} onClick={() => setPage(page + 1)}>Sau →</button>
        </div>
      </section>
    </main>
  );
}