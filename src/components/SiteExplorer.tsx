"use client";

import { useRef, useState } from "react";
import type { sites as sitesData } from "@/config/gioi-thieu";

type Site = (typeof sitesData)[number];

/** 3 thẻ cơ sở cao bằng nhau + MỘT bản đồ dùng chung phía dưới.
 *  Bấm thẻ nào, bản đồ chuyển sang cơ sở đó (luôn chỉ 1 bản đồ mở) nên các thẻ không bao giờ bị kéo giãn, vỡ bố cục.
 *  Bấm lại thẻ đang chọn để thu gọn bản đồ. */
export default function SiteExplorer({ sites }: { sites: readonly Site[] }) {
  const [sel, setSel] = useState<number | null>(0);
  const panelRef = useRef<HTMLDivElement>(null);

  function choose(i: number) {
    setSel((cur) => (cur === i ? null : i));
    // Màn hình hẹp: bản đồ nằm dưới cả 3 thẻ xếp dọc, kéo tới cho người dùng thấy
    if (sel !== i && typeof window !== "undefined" && window.innerWidth < 1024) {
      setTimeout(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 60);
    }
  }

  const cur = sel !== null ? sites[sel] : null;
  const src = cur ? `https://maps.google.com/maps?q=${encodeURIComponent(cur.mapQuery)}&z=17&hl=vi&output=embed` : "";

  return (
    <div className="mt-8">
      <div className="grid items-stretch gap-4 lg:grid-cols-3">
        {sites.map((s, i) => {
          const on = sel === i;
          return (
            <article
              key={s.tag}
              onClick={() => choose(i)}
              className={`relative flex cursor-pointer flex-col border-2 border-ink p-6 transition-all duration-200 ${
                on ? "-translate-y-1 bg-ink text-paper shadow-[6px_6px_0_0_var(--accent)]" : "bg-paper hover:-translate-y-0.5 hover:shadow-[4px_4px_0_0_var(--ink)]"
              }`}
            >
              {/* Đinh ghim đánh số — gợi cảm giác đang ghim vị trí lên bản đồ giấy */}
              <span className="site-pin" aria-hidden>{i + 1}</span>
              <p className={`font-mono text-xs uppercase tracking-[0.2em] ${on ? "text-neutral-300" : "text-accent"}`}>{s.tag} · Kế thừa {s.from}</p>
              <h3 className="mt-3 font-serif text-2xl font-black leading-tight">{s.addr}</h3>
              <p className={`mt-2 text-xs line-through ${on ? "text-neutral-400" : "text-neutral-500"}`}>Địa chỉ cũ: {s.old}</p>
              <ul className="mt-5 flex flex-wrap gap-2">
                {s.wards.map((w) => (
                  <li key={w} className={`border px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider ${on ? "border-paper/60" : "border-ink"}`}>{w}</li>
                ))}
              </ul>
              <p className="mt-5 text-sm">☎ {s.phone}</p>
              <p className={`mt-2 flex-1 text-sm ${on ? "text-neutral-300" : "text-neutral-700"}`}>{s.note}</p>
              <button
                type="button"
                aria-pressed={on}
                onClick={(e) => { e.stopPropagation(); choose(i); }}
                className={`mt-5 flex min-h-[44px] w-full items-center justify-between border-2 border-current px-4 py-2 font-mono text-xs uppercase tracking-widest transition-colors ${on ? "hover:bg-paper hover:text-ink" : "hover:bg-accent hover:text-paper"}`}
              >
                <span>{on ? "● Đang xem trên bản đồ" : "Xem trên bản đồ"}</span>
                <span aria-hidden>{on ? "×" : "↓"}</span>
              </button>
            </article>
          );
        })}
      </div>

      {/* Bản đồ dùng chung */}
      <div ref={panelRef} className="scroll-mt-32">
        {cur && (
          <div key={sel} className="mt-4 animate-[fadeIn_250ms_ease-out] border-2 border-ink bg-paper">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink px-4 py-3">
              <p className="min-w-0 font-mono text-xs uppercase tracking-widest">
                <span className="text-accent">{cur.tag}</span>
                <span className="mx-2 text-neutral-400">/</span>
                <span className="normal-case tracking-normal">{cur.addr}</span>
              </p>
              <a href={cur.map} target="_blank" rel="noopener noreferrer" className="font-mono text-[11px] uppercase tracking-widest hover:text-accent">
                Mở trong Google Maps ↗
              </a>
            </div>
            <iframe
              title={`Bản đồ ${cur.tag}`}
              src={src}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="block h-[300px] w-full sm:h-[380px]"
            />
          </div>
        )}
      </div>
    </div>
  );
}