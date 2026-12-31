"use client";
import { useMemo } from "react";
import { mediaUrl } from "@/lib/media";
import qrcode from "@/lib/vendor/qrcode-generator";
import { DEFAULT_BOARDS, type Office } from "@/lib/boards";

/* Trang "Trụ sở" của bảng Thông tin Tòa án: mỗi cơ sở một thẻ gồm bản đồ, địa chỉ và mã QR chỉ đường.
   Màn hình TV không chạm được, nên người dân quét QR bằng điện thoại để mở chỉ đường. */

/** Chuỗi ghim bản đồ: ô "Vị trí bản đồ" của quản trị → mặc định của đúng địa chỉ đó → chính địa chỉ. */
const place = (o: Office) =>
  o.mapQuery?.trim() || DEFAULT_BOARDS["thong-tin-toa-an"].offices?.find((d) => d.address === o.address)?.mapQuery || o.address;

/** Ghi chú địa chỉ cũ: ô của quản trị → mặc định của đúng địa chỉ đó. */
const note = (o: Office) =>
  o.note ?? DEFAULT_BOARDS["thong-tin-toa-an"].offices?.find((d) => d.address === o.address)?.note;

/** Bỏ dấu tiếng Việt cho đường dẫn trong QR: ngắn hơn nhiều nên mã thưa, đứng xa vẫn quét được (Google Maps vẫn hiểu). */
const short = (s: string) => encodeURIComponent(s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D")).replace(/%20/g, "+").replace(/%2C/g, ",");

function Qr({ value, label }: { value: string; label: string }) {
  const { n, d } = useMemo(() => {
    const q = qrcode(0, "L");
    q.addData(value);
    q.make();
    const n = q.getModuleCount();
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return { n, d };
  }, [value]);
  return (
    <svg viewBox={`-2 -2 ${n + 4} ${n + 4}`} className="h-full w-full bg-white" shapeRendering="crispEdges" role="img" aria-label={label}>
      <path d={d} fill="#14213d" />
    </svg>
  );
}

const Pin = ({ className }: { className: string }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
    <path d="M12 2a8 8 0 0 0-8 8c0 5.5 8 12 8 12s8-6.5 8-12a8 8 0 0 0-8-8zm0 11a3 3 0 1 1 0-6 3 3 0 0 1 0 6z" />
  </svg>
);

export default function OfficeBoard({ offices, hours }: { offices: Office[]; hours?: string }) {
  const parts = (hours || "").split("·").map((x) => x.trim()).filter(Boolean);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
      <ul className="grid flex-1 gap-3 md:min-h-0 md:grid-cols-3 md:grid-rows-[minmax(0,1fr)] lg:gap-4">
        {offices.map((o, i) => {
          const q = encodeURIComponent(place(o));
          const directions = `https://www.google.com/maps/dir/?api=1&destination=${q}`;
          const main = i === 0;
          return (
            <li key={i} style={{ animationDelay: `${i * 150}ms` }} className="ib-in flex min-h-0 flex-col bg-white text-[#14213d] shadow-[0_10px_30px_rgba(20,33,61,.18)]">
              <header className={`flex shrink-0 items-center gap-3 border-b-4 border-[#14213d] px-4 py-[.9vh] ${main ? "bg-[#14213d] text-white" : ""}`}>
                <span className={`font-black leading-none tabular-nums text-[clamp(22px,2.4vw,46px)] ${main ? "text-[#ffd814]" : "text-[#14213d]/30"}`} aria-hidden>{String(i + 1).padStart(2, "0")}</span>
                <b className="min-w-0 text-[clamp(18px,1.7vw,34px)] font-black uppercase leading-tight">{o.label}</b>
              </header>

              <div className="relative min-h-[220px] flex-1 overflow-hidden bg-[#e8ecf3] md:min-h-0">
                {/* Nằm dưới bản đồ: chỉ lộ ra khi bản đồ chưa tải được (mất mạng) */}
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-[#14213d]/45">
                  <Pin className="h-12 w-12" />
                  <span className="text-sm font-semibold">Đang tải bản đồ…</span>
                </div>
                <iframe
                  title={`Bản đồ ${o.label}`}
                  src={`https://maps.google.com/maps?q=${q}&z=16&hl=vi&output=embed`}
                  referrerPolicy="no-referrer-when-downgrade"
                  tabIndex={-1}
                  className="pointer-events-none absolute inset-0 h-full w-full border-0"
                />
                <a href={directions} target="_blank" rel="noopener noreferrer" aria-label={`Mở chỉ đường đến ${o.label} trong Google Maps`} className="absolute inset-0" />
              </div>

              {o.photo && <img src={mediaUrl(o.photo)} alt={o.label} className="h-[14vh] w-full shrink-0 object-cover" />}

              <div className="flex shrink-0 items-start gap-3 px-3 py-[.8vh]">
                <div className="flex min-w-0 flex-1 items-start gap-2">
                  <Pin className="mt-[.2em] h-[clamp(16px,1.2vw,24px)] w-[clamp(16px,1.2vw,24px)] shrink-0 text-[#cc0000]" />
                  <div>
                    <p className="text-[clamp(13px,1vw,20px)] font-semibold leading-snug">{o.address}</p>
                    {note(o) && <p className="mt-1 text-[clamp(11px,.8vw,16px)] leading-snug text-[#14213d]/75">({note(o)})</p>}
                  </div>
                </div>
                <figure className="flex shrink-0 flex-col items-center gap-1">
                  <div className="h-[clamp(80px,11.5vh,132px)] w-[clamp(80px,11.5vh,132px)] border-2 border-[#14213d]">
                    <Qr value={`https://www.google.com/maps/dir/?api=1&destination=${short(place(o))}`} label={`Mã QR chỉ đường đến ${o.label}`} />
                  </div>
                  <figcaption className="text-[clamp(10px,.7vw,13px)] font-bold uppercase">Quét để chỉ đường</figcaption>
                </figure>
              </div>
            </li>
          );
        })}
      </ul>
      {parts.length > 0 && (
        <div style={{ animationDelay: "450ms" }} className="ib-in flex shrink-0 flex-wrap items-center justify-center gap-x-[2.5vw] gap-y-2 bg-[#14213d] px-4 py-[1vh] text-white">
          <svg viewBox="0 0 24 24" className="h-[clamp(20px,1.8vw,34px)] w-[clamp(20px,1.8vw,34px)] text-[#ffd814]" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><circle cx="12" cy="12" r="9" /><path d="M12 7v5l4 2" /></svg>
          {parts.map((p) => <span key={p} className="text-[clamp(14px,1.35vw,27px)] font-bold">{p}</span>)}
        </div>
      )}
    </div>
  );
}