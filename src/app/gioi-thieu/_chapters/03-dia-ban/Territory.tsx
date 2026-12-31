"use client";

import { useEffect, useRef, useState } from "react";
import { IconInfo } from "@/app/gioi-thieu/_ui/Icons";
import TerritoryMap from "./TerritoryMap";
import { scrollBehavior } from "@/app/gioi-thieu/_core/env";
import type { Group } from "@/app/gioi-thieu/_core/data";

/**
 * Chương 03. Sơ đồ ô lục giác: mỗi phường mới là một ô, gom theo quận cũ; nhóm đang đọc được tô đậm.
 * Sơ đồ chỉ minh họa nhóm hành chính, không vẽ ranh giới địa lý. Toàn bộ 10 phường luôn nằm sẵn trong danh sách (chữ HTML thật).
 */
export default function Territory({ groups }: { groups: Group[] }) {
  const [sel, setSel] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const total = groups.reduce((n, g) => n + g.rows.length, 0);

  const pick = (i: number) => setSel(i);

  useEffect(() => {
    const els = Array.from(list.current?.querySelectorAll<HTMLElement>("[data-i]") ?? []);
    if (!els.length) return;
    const io = new IntersectionObserver(
      (es) => { for (const e of es) if (e.isIntersecting) pick(Number((e.target as HTMLElement).dataset.i)); },
      { rootMargin: "-42% 0px -48% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);

  const jump = (i: number) => {
    pick(i);
    list.current?.querySelector<HTMLElement>(`[data-i="${i}"]`)?.scrollIntoView({ behavior: scrollBehavior(), block: "center" });
  };

  return (
    <div className="gt-terr">
      <aside className="gt-terr__side" aria-label="Sơ đồ nhóm địa bàn">
        <p className="gt-terr__ttl">Sơ đồ địa bàn<em>{String(total).padStart(2, "0")} phường · {String(groups.length).padStart(2, "0")} nhóm</em></p>
        <TerritoryMap groups={groups} sel={sel} onPick={jump} />
        <ul className="gt-terr__legend">
          {groups.map((g, i) => (
            <li key={g.quan}>
              <button type="button" data-on={sel === i} aria-pressed={sel === i} onClick={() => jump(i)}>
                <b>Q.{g.so}</b>
                <span>{g.quan}</span>
                <i>{String(g.rows.length).padStart(2, "0")} phường mới</i>
              </button>
            </li>
          ))}
        </ul>
        <p className="gt-terr__cap"><IconInfo width={18} height={18} /><span>Sơ đồ minh họa theo nhóm hành chính, không thể hiện ranh giới địa lý.</span></p>
      </aside>

      <div ref={list} className="gt-terr__list">
        <dl className="gt-terr__ribbon" data-reveal="up" aria-label="Tóm tắt địa bàn">
          <div><dt>{String(groups.length).padStart(2, "0")}</dt><dd>Quận cũ hợp nhất</dd></div>
          <div><dt>{String(total).padStart(2, "0")}</dt><dd>Phường mới</dd></div>
          <div><dt>01</dt><dd>Tòa án phụ trách</dd></div>
        </dl>

        {groups.map((g, i) => (
          <section key={g.quan} className="gt-grp" data-i={i} data-on={sel === i}>
            <header>
              <button type="button" onClick={() => pick(i)}>
                <span className="gt-grp__so">Q.{g.so}</span>
                <span className="gt-grp__name">{g.quan}</span>
              </button>
              <span className="gt-grp__n">{String(g.rows.length).padStart(2, "0")} phường mới</span>
            </header>
            <ul>
              {g.rows.map((r) => (
                <li key={r.w}>
                  <div className="gt-ward__top">
                    <span className="gt-ward__stt">STT {String(r.stt).padStart(2, "0")}</span>
                  </div>
                  <h4>Phường {r.w}</h4>
                  <p><span>Phường cũ (trước 01/7/2025): </span>{r.o}</p>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}