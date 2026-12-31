"use client";
import { useEffect, useState } from "react";
import { useAdminKey } from "../../AdminShell";
import { mediaUrl } from "@/lib/media";
import { BOARD_LABELS, DEFAULT_BOARDS, type Board } from "@/lib/boards";
import PersonQr, { contactCard } from "@/components/PersonQr";
import LoadBar from "@/components/LoadBar";

const input = "w-full border border-neutral-300 bg-white px-2 py-1.5 text-base";
const btn = "border border-neutral-300 bg-white px-3 py-1.5 text-base font-semibold disabled:opacity-40";

const small = "border border-neutral-300 bg-white px-2.5 py-0.5 text-base font-semibold disabled:opacity-30";
const field = "block text-sm font-semibold text-neutral-600";
const FIELDS = [
  ["name", "Họ tên", "text", "sm:col-span-2"],
  ["role", "Chức danh", "text", "sm:col-span-3"],
  ["phone", "Số điện thoại", "tel", "sm:col-span-3"],
  ["email", "Email", "email", "sm:col-span-3"],
  ["address", "Địa chỉ", "text", "sm:col-span-3"],
  ["link", "Số Zalo hoặc website", "text", "sm:col-span-3"],
] as const;

const PER_PAGE = 10;
/** Bỏ dấu, chữ thường: gõ "truong que" vẫn tìm ra "Trương Quế". */
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();

const TV_PEOPLE_PER_PAGE = 8; // phải khớp số người mỗi trang trên TV (components/InfoBoards.tsx)
const THEMES = [["blue", "Xanh", "#0b2a7a"], ["yellow", "Vàng", "#ffd814"], ["red", "Đỏ", "#b5121b"]] as const;
const duration = (s: number) => (s < 60 ? `${s} giây` : `${Math.floor(s / 60)} phút${s % 60 ? ` ${s % 60} giây` : ""}`);
const step = "w-10 shrink-0 text-xl font-semibold hover:bg-neutral-100 disabled:opacity-30";

/** Cài đặt chung của một bảng: tiêu đề, màu nền, tốc độ lật + dải xem trước một vòng trên TV. */
function BoardSettings({ b, edit }: { b: Board; edit: (fn: (d: Board) => void) => void }) {
  const pages = b.people ? Math.max(1, Math.ceil(b.people.length / TV_PEOPLE_PER_PAGE)) : b.forms ? 1 : 2;
  const secs = Math.max(5, b.seconds || 15); // giống cách TV tính
  const setSecs = (n: number) => edit((d) => { d.seconds = Math.max(5, n); });
  const color = THEMES.find(([k]) => k === b.theme)?.[2] ?? THEMES[0][2];

  return (
    <section className="border border-neutral-300 bg-white" aria-label="Cài đặt bảng">
      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 p-3">
        <label className={`${field} min-w-56 flex-1`}>Tiêu đề
          <input className={`${input} mt-1 h-10 font-normal text-neutral-900`} value={b.title} onChange={(e) => edit((d) => { d.title = e.target.value; })} />
        </label>
        <fieldset>
          <legend className={`${field} mb-1`}>Màu nền</legend>
          <div className="flex h-10 items-center gap-2">
            {THEMES.map(([k, name, hex]) => (
              <label key={k} title={name} className="cursor-pointer">
                <input type="radio" name="board-theme" className="peer sr-only" checked={b.theme === k} onChange={() => edit((d) => { d.theme = k; })} />
                <span className="block h-8 w-8 border border-black/20 outline-offset-2 peer-checked:outline peer-checked:outline-2 peer-checked:outline-neutral-900 peer-focus-visible:ring-2 peer-focus-visible:ring-neutral-500" style={{ background: hex }} />
                <span className="sr-only">{name}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <label htmlFor="board-seconds" className={`${field} mb-1`}>Mỗi trang hiện (giây)</label>
          <div className="flex h-10 border border-neutral-300">
            <button type="button" className={step} aria-label="Lật nhanh hơn (bớt 5 giây)" disabled={secs <= 5} onClick={() => setSecs(secs - 5)}>−</button>
            <input id="board-seconds" type="number" min={5} className="w-16 border-x border-neutral-300 text-center text-lg font-bold [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" value={b.seconds || ""} onChange={(e) => edit((d) => { d.seconds = Number(e.target.value); })} onBlur={() => setSecs(secs)} />
            <button type="button" className={step} aria-label="Lật chậm hơn (thêm 5 giây)" onClick={() => setSecs(secs + 5)}>+</button>
          </div>
        </div>
      </div>
      <div className="border-t border-neutral-200 bg-neutral-50 px-3 py-2">
        <p className="text-sm text-neutral-600" aria-live="polite">
          TV {pages > 1 ? <>lật hết <b className="text-neutral-900">{pages} trang</b> trong</> : <>hiện <b className="text-neutral-900">1 trang</b> trong</>} <b className="text-neutral-900">{duration(pages * secs)}</b>
        </p>
        <div className="mt-1.5 flex gap-0.5" aria-hidden="true">
          {Array.from({ length: pages }, (_, i) => <span key={i} className="h-1.5 min-w-0 flex-1" style={{ background: color }} />)}
        </div>
      </div>
    </section>
  );
}

export default function BoardsAdminPage() {
  const { key: adminKey } = useAdminKey();
  const [boards, setBoards] = useState<Record<string, Board> | null>(null);
  const [tab, setTab] = useState("hoa-giai-vien");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [pg, setPg] = useState(0);
  const [fresh, setFresh] = useState(-1); // người vừa thêm: tự đưa con trỏ vào ô Họ tên

  useEffect(() => {
    if (!adminKey) return;
    fetch("/api/admin/bulletin/boards", { headers: { "x-admin-key": adminKey }, cache: "no-store" })
      .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error); setBoards(d.boards); })
      .catch((e) => setMsg(e.message || "Không tải được dữ liệu."));
  }, [adminKey]);

  const b = boards?.[tab];
  if (!b) return <p className="p-6">{msg || <LoadBar />}</p>;

  // Sửa trên bản sao mới nhất để ảnh tải xong không ghi đè chữ vừa gõ
  const edit = (fn: (d: Board) => void) => {
    setBoards((all) => { const d = structuredClone(all![tab]); fn(d); return { ...all!, [tab]: d }; });
    setMsg("Chưa lưu");
  };

  async function upload(file: File | undefined, apply: (d: Board, url: string) => void) {
    if (!file) return;
    setBusy(true);
    try {
      if (file.size > 15 * 1024 * 1024) throw new Error("Ảnh vượt quá 15MB.");
      const r = await fetch("/api/admin/bulletin/upload", { method: "POST", headers: { "x-admin-key": adminKey, "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(file.name) }, body: file });
      const d = await r.json();
      if (!r.ok || !d.url) throw new Error(d.error || "Tải ảnh thất bại.");
      edit((x) => apply(x, d.url));
    } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  }

  async function save() {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/bulletin/boards", { method: "PUT", headers: { "x-admin-key": adminKey, "Content-Type": "application/json" }, body: JSON.stringify({ key: tab, data: boards![tab] }) });
      setMsg(r.ok ? "Đã lưu" : (await r.json()).error);
    } catch { setMsg("Lưu thất bại."); }
    setBusy(false);
  }

  const move = (i: number, step: number) => {
    edit((d) => { const l = d.people!; const j = i + step; if (l[j]) [l[i], l[j]] = [l[j], l[i]]; });
    setFresh(-1);
    setPg(Math.floor((i + step) / PER_PAGE)); // đi theo người vừa chuyển sang trang khác
  };
  const q = plain(query.trim());
  const found = (b.people ?? []).map((p, i) => ({ p, i }))
    .filter(({ p }) => !q || plain(`${p.name} ${p.role} ${p.phone || ""} ${p.email || ""}`).includes(q));
  const lastPage = Math.max(0, Math.ceil(found.length / PER_PAGE) - 1);
  const cur = Math.min(pg, lastPage);
  const add = () => {
    const n = b.people!.length;
    edit((d) => { d.people!.push({ honorific: "Ông", name: "", role: "", photo: "" }); });
    setQuery(""); setFresh(n); setPg(Math.floor(n / PER_PAGE));
  };
  const pager = lastPage > 0 && (
    <nav className="flex items-center justify-center gap-2 text-base" aria-label="Phân trang">
      <button type="button" className={small} disabled={cur === 0} onClick={() => { setFresh(-1); setPg(0); }}>Đầu</button>
      <button type="button" className={small} disabled={cur === 0} onClick={() => { setFresh(-1); setPg(cur - 1); }}>Trước</button>
      <span>Trang {cur + 1} / {lastPage + 1}</span>
      <button type="button" className={small} disabled={cur === lastPage} onClick={() => { setFresh(-1); setPg(cur + 1); }}>Sau</button>
      <button type="button" className={small} disabled={cur === lastPage} onClick={() => { setFresh(-1); setPg(lastPage); }}>Cuối</button>
    </nav>
  );

  return (
    <div className="space-y-4 p-4">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 bg-white py-2">
        {Object.entries(BOARD_LABELS).map(([k, label]) => (
          <button key={k} type="button" className={`${btn} ${k === tab ? "!bg-neutral-900 text-white" : ""}`} onClick={() => { setTab(k); setMsg(""); }}>{label}</button>
        ))}
        <span className="ml-auto text-base text-neutral-600" role="status">{msg}</span>
        <button type="button" className={`${btn} !bg-neutral-900 px-6 text-white`} disabled={busy} onClick={save}>Lưu</button>
      </div>
      <BoardSettings b={b} edit={edit} />
      {b.people && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="mr-auto text-lg font-bold">Danh sách ({q ? `${found.length}/` : ""}{b.people.length} người)</h2>
            <input type="search" className={`${input} sm:!w-72`} aria-label="Tìm người" placeholder="Tìm theo tên, chức danh, SĐT, email" value={query} onChange={(e) => { setQuery(e.target.value); setPg(0); setFresh(-1); }} />
            <button type="button" className={btn} onClick={add}>+ Thêm người</button>
          </div>
          {!found.length && <p className="border border-dashed border-neutral-300 p-4 text-center text-base">Không tìm thấy ai khớp với “{query}”.</p>}
          {found.slice(cur * PER_PAGE, (cur + 1) * PER_PAGE).map(({ p, i }) => {
            const card = contactCard(p);
            return (
              <article key={i} className="border border-neutral-300 bg-white">
                <header className="flex items-center gap-2 border-b border-neutral-200 bg-neutral-50 px-3 py-1.5">
                  <b className="min-w-0 flex-1 truncate text-base">{i + 1}. {p.name || "Người mới"}</b>
                  <button type="button" className={small} aria-label="Đưa lên" disabled={busy || !!q || i === 0} onClick={() => move(i, -1)}>↑</button>
                  <button type="button" className={small} aria-label="Đưa xuống" disabled={busy || !!q || i === b.people!.length - 1} onClick={() => move(i, 1)}>↓</button>
                  <button type="button" className={`${small} text-red-700`} disabled={busy} onClick={() => { if (confirm(`Xóa ${p.name || "người này"}?`)) edit((d) => { d.people!.splice(i, 1); }); }}>Xóa</button>
                </header>
                <div className="grid gap-3 p-3 md:grid-cols-[6rem_minmax(0,1fr)_7rem]">
                  <div className="flex flex-col items-center gap-1">
                    <label className="flex h-28 w-24 cursor-pointer items-center justify-center overflow-hidden border border-dashed border-neutral-300 text-sm text-neutral-500">
                      {p.photo ? <img src={mediaUrl(p.photo)} alt={`Ảnh của ${p.name}`} className="h-full w-full object-cover" /> : "+ Thêm ảnh"}
                      <input type="file" accept="image/*" className="sr-only" aria-label={`Chọn ảnh của ${p.name}`} disabled={busy} onChange={(e) => { upload(e.target.files?.[0], (d, u) => { d.people![i].photo = u; }); e.target.value = ""; }} />
                    </label>
                    {p.photo && <button type="button" className="text-sm underline" onClick={() => edit((d) => { d.people![i].photo = ""; })}>Bỏ ảnh</button>}
                  </div>
                  <div className="grid content-start gap-2 sm:grid-cols-6">
                    <label className={`${field} sm:col-span-1`}>Ông/Bà
                      <select className={input} value={p.honorific} onChange={(e) => edit((d) => { d.people![i].honorific = e.target.value; })}><option>Ông</option><option>Bà</option></select>
                    </label>
                    {FIELDS.map(([k, label, type, span]) => (
                      <label key={k} className={`${field} ${span}`}>{label}
                        <input type={type} autoFocus={i === fresh && k === "name"} className={input} value={p[k] || ""} onChange={(e) => edit((d) => { d.people![i][k] = e.target.value; })} />
                      </label>
                    ))}
                  </div>
                  <div className="flex flex-col items-center gap-1 text-center text-sm text-neutral-500">
                    <div className="flex h-28 w-28 items-center justify-center border border-neutral-200">
                      {card ? <PersonQr value={card} label={`Mã QR của ${p.name}`} />
                        : p.qr ? <img src={mediaUrl(p.qr)} alt={`Mã QR cũ của ${p.name}`} className="h-full w-full object-contain" />
                        : <span className="px-2">Nhập liên hệ để tạo mã QR</span>}
                    </div>
                    {!card && p.qr && <button type="button" className="underline" onClick={() => edit((d) => { d.people![i].qr = ""; })}>Bỏ mã cũ</button>}
                  </div>
                </div>
              </article>
            );
          })}
          {pager}
        </section>
      )}
      {b.forms && (
        <section className="space-y-2">
          <h2 className="text-lg font-bold">Biểu mẫu ({b.forms.length})</h2>
          <div className="space-y-2 border border-neutral-300 bg-white p-3">
            <label className={field}>Dòng giới thiệu
              <input className={input} value={b.intro || ""} onChange={(e) => edit((d) => { d.intro = e.target.value; })} />
            </label>
            <label className={field}>Lời kết
              <input className={input} value={b.outro || ""} onChange={(e) => edit((d) => { d.outro = e.target.value; })} />
            </label>
          </div>
          <div className="grid items-start gap-3 lg:grid-cols-3">
            {b.forms.map((f, i) => (
              <article key={i} className="space-y-2 border border-neutral-300 bg-white p-3">
                <label className={field}>Tên đơn
                  <textarea className={input} rows={2} value={f.title} onChange={(e) => edit((d) => { d.forms![i].title = e.target.value; })} />
                </label>
                <label className={field}>Ghi chú
                  <textarea className={input} rows={3} value={f.note} onChange={(e) => edit((d) => { d.forms![i].note = e.target.value; })} />
                </label>
                <label className={field}>Link xem và tải đơn
                  <input type="url" className={input} value={f.link} onChange={(e) => edit((d) => { d.forms![i].link = e.target.value; })} />
                </label>
                <div className="flex items-end justify-between gap-2">
                  <div className="h-28 w-28 border border-neutral-200">{f.link?.trim() && <PersonQr value={f.link.trim()} label={`Mã QR của ${f.title}`} />}</div>
                  <button type="button" className={`${small} text-red-700`} onClick={() => { if (confirm(`Xóa ${f.title || "mẫu này"}?`)) edit((d) => { d.forms!.splice(i, 1); }); }}>Xóa</button>
                </div>
              </article>
            ))}
          </div>
          <button type="button" className={btn} onClick={() => edit((d) => { d.forms!.push({ title: "", note: "", link: "" }); })}>+ Thêm biểu mẫu</button>
        </section>
      )}
      {b.offices && (
        <section className="space-y-2">
          <h2 className="text-lg font-bold">Trang 1: thông báo và trụ sở</h2>
          <div className="space-y-2 border border-neutral-300 bg-white p-3">
            <label className={field}>Ngày áp dụng
              <input className={input} value={b.since ?? DEFAULT_BOARDS[tab]?.since ?? ""} onChange={(e) => edit((d) => { d.since = e.target.value; })} />
            </label>
            <label className={field}>Lời thông báo (mỗi đoạn một dòng)
              <textarea className={input} rows={6} value={b.intro ?? DEFAULT_BOARDS[tab]?.intro ?? ""} onChange={(e) => edit((d) => { d.intro = e.target.value; })} />
            </label>
          </div>
          <div className="grid items-start gap-3 lg:grid-cols-3">
            {b.offices.map((o, i) => (
              <article key={i} className="border border-neutral-300 bg-white">
                <header className="truncate border-b border-neutral-200 bg-neutral-50 px-3 py-2 text-base font-bold">{o.label || `Cơ sở ${i + 1}`}</header>
                <div className="space-y-2 p-3">
                  <label className="flex h-36 cursor-pointer items-center justify-center overflow-hidden border border-dashed border-neutral-300 text-base text-neutral-500">
                    {o.photo ? <img src={mediaUrl(o.photo)} alt={`Ảnh ${o.label}`} className="h-full w-full object-cover" /> : "+ Thêm ảnh"}
                    <input type="file" accept="image/*" className="sr-only" aria-label={`Chọn ảnh ${o.label}`} disabled={busy} onChange={(e) => { upload(e.target.files?.[0], (d, u) => { d.offices![i].photo = u; }); e.target.value = ""; }} />
                  </label>
                  {o.photo && <button type="button" className="text-sm underline" onClick={() => edit((d) => { d.offices![i].photo = ""; })}>Bỏ ảnh</button>}
                  <label className={field}>Tên cơ sở
                    <input className={input} value={o.label} onChange={(e) => edit((d) => { d.offices![i].label = e.target.value; })} />
                  </label>
                  <label className={field}>Địa chỉ
                    <textarea className={input} rows={2} value={o.address} onChange={(e) => edit((d) => { d.offices![i].address = e.target.value; })} />
                  </label>
                  <label className={field}>Ghi chú địa chỉ cũ
                    <textarea className={input} rows={2} value={o.note ?? DEFAULT_BOARDS[tab]?.offices?.find((d) => d.address === o.address)?.note ?? ""} onChange={(e) => edit((d) => { d.offices![i].note = e.target.value; })} />
                  </label>
                  <label className={field}>Vị trí bản đồ (để trống thì dùng địa chỉ)
                    <textarea className={input} rows={2} placeholder="Tên hoặc tọa độ trên Google Maps" value={o.mapQuery || ""} onChange={(e) => edit((d) => { d.offices![i].mapQuery = e.target.value; })} />
                  </label>
                </div>
              </article>
            ))}
          </div>
          <label className={`${field} border border-neutral-300 bg-white p-3`}>Giờ làm việc (ngăn các ý bằng dấu ·)
            <input className={input} value={b.hours || ""} onChange={(e) => edit((d) => { d.hours = e.target.value; })} />
          </label>
        </section>
      )}
      {b.areas && (
        <section className="space-y-2">
          <h2 className="text-lg font-bold">Trang 2: thẩm quyền</h2>
          {b.areas.map((a, i) => (
            <article key={i} className="grid gap-3 border border-neutral-300 bg-white p-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <label className={field}>Tiêu đề
                <textarea className={input} rows={3} value={a.title} onChange={(e) => edit((d) => { d.areas![i].title = e.target.value; })} />
              </label>
              <label className={field}>Danh sách địa bàn, cách nhau bằng dấu phẩy ({a.items.split(",").filter((x) => x.trim()).length} mục)
                <textarea className={input} rows={3} value={a.items} onChange={(e) => edit((d) => { d.areas![i].items = e.target.value; })} />
              </label>
            </article>
          ))}
          <label className={`${field} border border-neutral-300 bg-white p-3`}>Lời kết
            <textarea className={input} rows={2} value={b.outro ?? DEFAULT_BOARDS[tab]?.outro ?? ""} onChange={(e) => edit((d) => { d.outro = e.target.value; })} />
          </label>
        </section>
      )}
    </div>
  );
}