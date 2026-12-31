"use client";

import { useEffect, useRef, useState } from "react";
import { IconPhone } from "@/app/gioi-thieu/_ui/Icons";
import type { sites as sitesData } from "@/config/gioi-thieu";
import { ui } from "@/app/gioi-thieu/_core/store";

type Site = (typeof sitesData)[number];

const isNum = (p: string) => /^\d+$/.test(p);
/** 02838222722 → 028 3822 2722; 0369151515 → 0369 151 515 (chỉ để hiển thị trên nút, liên kết gọi vẫn dùng số liền) */
const fmt = (p: string) => (p.length === 11 ? `${p.slice(0, 3)} ${p.slice(3, 7)} ${p.slice(7)}` : p.length === 10 ? `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7)}` : p);

/**
 * Chương 04. Ba cơ sở = ba "cảnh" kiến trúc riêng trong phòng trưng bày cong của cảnh 3D; camera xoay về tấm của cơ sở đang xem.
 * Mỗi cảnh có bố cục chữ khác nhau (a / b / c). Địa chỉ và điện thoại của cả ba cơ sở luôn hiển thị; bản đồ nhúng chỉ nạp cho cơ sở đang xem.
 */
/** Chạy khi trình duyệt rảnh (dự phòng setTimeout), để việc nạp bản đồ không giành thời gian với lúc người dùng đang cuộn. */
const idle = (fn: () => void) => (typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(fn, { timeout: 1200 }) : window.setTimeout(fn, 250));

/** Tách chuỗi theo dấu phân cách; mỗi đoạn không bị ngắt giữa chừng ("TP. Hồ Chí Minh" luôn đi liền), chỉ xuống dòng giữa các đoạn. */
function Segs({ text, sep }: { text: string; sep: "," | "·" }) {
  const parts = text.split(sep === "," ? /,\s*/ : /\s*·\s*/);
  return (
    <>
      {parts.map((t, k) => (
        <span key={k}>
          <span className="gt-nb">{t}{k < parts.length - 1 ? (sep === "," ? "," : " ·") : ""}</span>
          {k < parts.length - 1 && " "}
        </span>
      ))}
    </>
  );
}

export default function Facilities({ sites }: { sites: readonly Site[] }) {
  const [sel, setSel] = useState(0);
  const [warm, setWarm] = useState(0); // số bản đồ đã được phép nạp (nạp trước, lần lượt từng cái)
  const root = useRef<HTMLDivElement>(null);

  /* Nạp bản đồ TRƯỚC khi người dùng cuộn tới (cách ~1800px) và lần lượt từng cái, mỗi cái chỉ bắt đầu khi cái trước đã xong và trình duyệt rảnh.
     Trước đây bản đồ chỉ được tạo đúng lúc cuộn tới cơ sở đó nên phải tải khung nhúng nặng giữa lúc đang cuộn → bị khựng. */
  useEffect(() => {
    const el = root.current; if (!el) return;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      for (const href of ["https://www.google.com", "https://maps.gstatic.com"]) {
        const l = document.createElement("link"); l.rel = "preconnect"; l.href = href; l.crossOrigin = ""; document.head.appendChild(l);
      }
      idle(() => setWarm((w) => Math.max(w, 1)));
    }, { rootMargin: "1800px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const els = Array.from(root.current?.querySelectorAll<HTMLElement>("[data-i]") ?? []);
    const io = new IntersectionObserver(
      (es) => { for (const e of es) if (e.isIntersecting) { const i = Number((e.target as HTMLElement).dataset.i); ui.fac = i; setSel(i); } },
      { rootMargin: "-42% 0px -48% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => { io.disconnect(); ui.fac = 0; };
  }, []);

  const variant = ["a", "b", "c"];
  // Cơ sở không có số riêng ("Liên hệ trụ sở chính…") thì nút gọi dùng số của trụ sở chính
  const mainPhones = (sites[0]?.phone ?? "").split(" · ").filter(isNum);
  return (
    <div ref={root} className="gt-fac">
      {sites.map((s, i) => {
        const on = sel === i;
        const phones = s.phone.split(" · ");
        const own = phones.filter(isNum);
        const calls = own.length ? own : mainPhones.slice(0, 1);
        const src = `https://maps.google.com/maps?q=${encodeURIComponent(s.mapQuery)}&z=17&hl=vi&output=embed`;
        return (
          <article key={s.tag} className="gt-fb" data-v={variant[i % 3]} data-i={i} data-on={on}>
            <div className="gt-fb__card">
            <header className="gt-fb__head">
              <b className="gt-fb__no" aria-hidden>{String(i + 1).padStart(2, "0")}<small>/{String(sites.length).padStart(2, "0")}</small></b>
              <p className="gt-fb__tag">{s.tag} · Kế thừa {s.from}</p>
              <h3 className="gt-fb__addr" aria-label={s.addr}><Segs text={s.addr} sep="," /></h3>
            </header>


            <dl className="gt-fb__dl">
              <div>
                <dt>Điện thoại</dt>
                <dd className="gt-fb__tel">
                  {phones.map((p, k) => (
                    <span key={p}>{k > 0 && <i aria-hidden> · </i>}{isNum(p) ? <a href={`tel:${p}`}>{fmt(p)}</a> : <em>{p}</em>}</span>
                  ))}
                </dd>
              </div>
              <div><dt>Địa chỉ cũ</dt><dd><Segs text={s.old} sep="," /></dd></div>
              <div><dt>Phụ trách các phường</dt><dd><Segs text={s.wards.join(" · ")} sep="·" /></dd></div>
              <div><dt>Ghi chú</dt><dd>{s.note}</dd></div>
            </dl>

            <div className="gt-fb__act">
              {calls.map((p) => (
                <a key={p} className="gt-act" href={`tel:${p}`}>
                  <IconPhone />{own.length ? `Gọi ${fmt(p)}` : "Gọi trụ sở chính"}
                </a>
              ))}
            </div>
            </div>

            <div className="gt-fb__map">
              <div className="gt-fb__frame">
                {(on || i < warm) && (
                  <iframe
                    title={`Bản đồ ${s.tag}: ${s.addr}`} src={src} referrerPolicy="no-referrer-when-downgrade" tabIndex={on ? 0 : -1}
                    onLoad={(e) => { e.currentTarget.dataset.ready = "1"; idle(() => setWarm((w) => Math.max(w, i + 2))); }}
                  />
                )}
              </div>
              <p className="gt-fb__line">
                <span><b>{s.tag}</b> {s.addr}</span>
                <a href={s.map} target="_blank" rel="noopener noreferrer">Mở trong Google Maps ↗</a>
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );
}
