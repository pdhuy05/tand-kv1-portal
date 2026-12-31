"use client";
import { useEffect, useState } from "react";
import { mediaUrl } from "@/lib/media";
import { DEFAULT_BOARDS, type Board } from "@/lib/boards";
import OfficeBoard from "@/components/OfficeBoard";
import AreaBoard from "@/components/AreaBoard";
import FormBoard from "@/components/FormBoard";
import PersonQr, { contactCard } from "@/components/PersonQr";

const PER_PAGE = 8;

export default function InfoBoards({ boardKey, onDuration }: { boardKey: string; onDuration?: (key: string, ms: number) => void }) {
  const [b, setB] = useState<Board | null>(null);
  const [page, setPage] = useState(0);

  useEffect(() => {
    const cacheKey = `bt-board-${boardKey}`;
    try { const s = localStorage.getItem(cacheKey); if (s) setB(JSON.parse(s)); } catch {}
    const load = () => fetch(`/api/bulletin/boards?key=${boardKey}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => { if (!d.data) { if (DEFAULT_BOARDS[boardKey]) setB(DEFAULT_BOARDS[boardKey]); return; } setB(d.data); try { localStorage.setItem(cacheKey, JSON.stringify(d.data)); } catch {} })
      .catch(() => {});
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [boardKey]);

  const people = b?.people;
  const pages = people ? Math.max(1, Math.ceil(people.length / PER_PAGE)) : b?.forms ? 1 : 2;
  useEffect(() => {
    const t = setInterval(() => setPage((p) => p + 1), Math.max(5, b?.seconds || 15) * 1000);
    return () => clearInterval(t);
  }, [b?.seconds, page]); // có "page" để bấm chuyển trang thì đếm giờ lại từ đầu

  // Báo cho trang TV biết cần bao lâu để lật hết các trang, để không chuyển tab giữa chừng
  const totalMs = b ? pages * Math.max(5, b.seconds || 15) * 1000 : 0;
  useEffect(() => { if (totalMs) onDuration?.(boardKey, totalMs); }, [boardKey, totalMs, onDuration]);

  if (!b) return <p className="m-auto text-neutral-500">Đang tải…</p>;
  const cur = page % pages;
  const blue = b.theme === "blue";
  const red = b.theme === "red";
  const bg = blue ? "bg-[#0b2a7a] text-white" : red ? "bg-[#b5121b] text-white" : "bg-[#ffd814] text-[#14213d]";

  return (
    <div className={`flex min-h-0 flex-1 flex-col gap-3 p-3 lg:p-5 ${bg}`}>
      <style>{`@keyframes ib-in{from{opacity:0;transform:translateY(18px) scale(.97)}} .ib-in{animation:ib-in .7s cubic-bezier(.22,1,.36,1) backwards} @media (prefers-reduced-motion:reduce){.ib-in{animation:none}}`}</style>
      <h2 className={`shrink-0 text-center font-serif text-[clamp(20px,2.2vw,40px)] font-black uppercase ${blue || red ? "text-[#ffd23f]" : ""}`}>{b.title}</h2>
      {b.forms ? (
        <FormBoard forms={b.forms} intro={b.intro} outro={b.outro} />
      ) : people ? (
        <ul key={cur} className="flex min-h-0 flex-1 flex-wrap content-center justify-center gap-[1vw]">
          {people.slice(cur * PER_PAGE, (cur + 1) * PER_PAGE).map((p, i) => (
            // Một khoảng cách chung 1.2vh cho mọi phía; ảnh và mã QR cùng cỡ nên thẳng cột, chữ cũng thẳng cột
            <li key={i} style={{ animationDelay: `${i * 70}ms` }} className="ib-in mt-[4vh] flex min-h-0 w-full flex-col gap-[1.2vh] bg-white p-[1.2vh] text-[#14213d] shadow-xl md:w-[calc((100%-1vw)/2)] xl:h-[calc((100%-1vw)/2-4vh)] xl:w-[calc((100%-3vw)/4)]">
              <div className="flex shrink-0 items-end gap-[1.5vh] px-[1.2vh]">
                <div className="-mt-[5.2vh] h-[13.5vh] w-[13.5vh] shrink-0 overflow-hidden border-4 border-white bg-[#dfe5f3] shadow-lg">
                  {p.photo ? <img src={mediaUrl(p.photo)} alt={p.name} className="h-full w-full object-cover" /> : (
                    <svg viewBox="0 0 60 60" className="h-full w-full text-[#9aa8c9]" role="img" aria-label="Chưa có ảnh" fill="currentColor"><circle cx="30" cy="24" r="11" /><path d="M9 60c0-14 9-22 21-22s21 8 21 22z" /></svg>
                  )}
                </div>
                <div className="min-w-0 flex-1" style={{ containerType: "inline-size" }}>
                  <b className="block truncate text-[min(8cqw,3.3vh)] font-extrabold leading-tight">{p.name}</b>
                  <div className="mt-[1vh] flex flex-wrap gap-1 text-[min(5.5cqw,1.6vh)] font-semibold">
                    <span className="bg-[#e3e8fb] px-2.5 py-0.5">{p.honorific === "Bà" ? "Bà" : "Ông"}</span>
                    <span className="bg-[#fbefc8] px-2.5 py-0.5">Hòa giải viên</span>
                  </div>
                </div>
              </div>
              <div className="flex min-h-0 flex-1 items-center gap-[1.5vh] bg-[#14213d] p-[1.2vh] text-white">
                <div className="flex h-[13.5vh] w-[13.5vh] shrink-0 items-center justify-center bg-white p-1.5">
                  {contactCard(p) ? <PersonQr value={contactCard(p)} label={`Mã QR liên hệ của ${p.name}`} /> : p.qr ? <img src={mediaUrl(p.qr)} alt={`Mã QR của ${p.name}`} className="h-full w-full object-contain" /> : (
                    <span className="flex h-full w-full items-center justify-center border-2 border-dashed border-[#9aa8c9] text-[1.6vh] font-semibold text-[#6b7aa0]">Mã QR</span>
                  )}
                </div>
                <p className="line-clamp-5 min-w-0 flex-1 text-[clamp(12px,0.95vw,19px)] leading-snug">{p.role}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <>
          {/* Trang trụ sở luôn được giữ lại (chỉ ẩn đi) để bản đồ không phải tải lại mỗi lần lật trang */}
          <div className={cur === 0 ? "contents" : "hidden"}>
            {/* Đúng thứ tự tấm bảng in: ngày áp dụng và lời thông báo đứng trước trụ sở */}
            <div className="flex shrink-0 flex-col bg-white text-[#14213d] shadow-[0_10px_30px_rgba(20,33,61,.18)] md:flex-row">
              <p className="flex shrink-0 items-center justify-center bg-[#14213d] px-[1.6vw] py-[1vh] text-center text-[clamp(17px,min(1.5vw,2.8vh),30px)] font-black uppercase leading-tight text-white md:w-[16%]">{b.since ?? DEFAULT_BOARDS[boardKey]?.since}</p>
              <div className="min-w-0 flex-1 space-y-[.5vh] px-[1.4vw] py-[1.2vh]">
                {(b.intro ?? DEFAULT_BOARDS[boardKey]?.intro)?.split("\n").filter((x) => x.trim()).map((x, i) => (
                  <p key={i} className="text-[clamp(14px,min(1vw,1.85vh),20px)] font-semibold leading-snug">{x}</p>
                ))}
              </div>
            </div>
            <OfficeBoard offices={b.offices ?? []} hours={b.hours} /></div>
          {cur !== 0 && (
        
        <AreaBoard areas={b.areas ?? []} outro={b.outro ?? DEFAULT_BOARDS[boardKey]?.outro} />
          )}
        </>
      )}
      {pages > 1 && (
        // Chấm trang: chấm đang xem kéo dài và đầy dần theo số giây mỗi trang. "!rounded-full" vì globals.css ép góc vuông
        <div className="flex shrink-0 items-center justify-center gap-1.5" role="group" aria-label="Chuyển trang">
          <style>{`@keyframes ib-fill{from{transform:scaleX(0)}} @media (prefers-reduced-motion:reduce){.ib-fill{animation:none!important}}`}</style>
          {Array.from({ length: pages }, (_, i) => (
            <button key={i} type="button" onClick={() => setPage(i)} aria-label={`Xem trang ${i + 1} trên ${pages}`} aria-current={i === cur ? "page" : undefined} className="cursor-pointer px-1 py-2 !outline-none opacity-40 transition-opacity hover:opacity-100 focus-visible:opacity-100">
            <span className={`relative block h-1.5 overflow-hidden overflow-hidden !rounded-full transition-all duration-500 ease-[cubic-bezier(.22,1,.36,1)] ${i === cur ? "w-5" : "w-1.5"} ${blue ? "bg-white/30" : "bg-[#14213d]/25"}`}>
              {i === cur && <span className={`ib-fill absolute inset-0 origin-left !rounded-full ${blue ? "bg-[#ffd23f]/60" : "bg-[#14213d]/50"}`} style={{ animation: `ib-fill ${Math.max(5, b.seconds || 15)}s linear both` }} />}
            </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}