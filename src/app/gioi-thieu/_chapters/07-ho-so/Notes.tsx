"use client";

import type { CSSProperties } from "react";
import { IconClock } from "@/app/gioi-thieu/_ui/Icons";
import type { Note } from "./parse";
import { useReveal } from "./use-reveal";
import "./notes.css";

type Copy = Extract<Note, { kind: "copy" }>;

const rv = (i: number, n = 0) => ({ "--i": i, "--n": n }) as CSSProperties;

/**
 * Chặng 3 · ghi đúng, tránh nhầm — hai nhóm theo đúng nội dung config:
 *  · "Ghi đúng trên đơn": MẪU ĐIỀN. Mỗi dòng là một ô của tờ đơn: nhãn nhỏ, giá trị cỡ lớn được "điền" vào (quét từ trái sang) và tô bút dạ vàng, kèm dấu tick.
 *  · "Cần biết thêm": biển tên cũ bị gạch chéo (đỏ mực, vẽ dần) kèm chú thích; và mũi tên ba nhánh gộp về một cho câu về vụ án kế thừa.
 */
export default function Notes({ copies, others }: { copies: Copy[]; others: Note[] }) {
  const [ref, phase] = useReveal<HTMLDivElement>(0.25);
  return (
    <div className="gt-nt" ref={ref} data-phase={phase}>
      {copies.length > 0 && (
        <section className="gt-nt__grp">
          <h4>Ghi đúng trên đơn</h4>
          <div className="gt-nt__form">
            {copies.map((n, i) => (
              <div className="gt-nt__field" key={n.label} style={rv(i, n.value.length)}>
                <small>{n.label}</small>
                <p><span className="gt-nt__hl"><span className="gt-nt__tx">{n.value}</span></span></p>
                <svg className="gt-nt__ok" viewBox="0 0 24 24" aria-hidden focusable="false"><circle cx="12" cy="12" r="10" /><path d="M7 12.5l3.5 3.5L17 9" /></svg>
              </div>
            ))}
          </div>
        </section>
      )}

      {others.length > 0 && (
        <section className="gt-nt__grp">
          <h4>Cần biết thêm</h4>
          <ul className="gt-nt__list">
            {others.map((n, i) => (
              <li key={i} className="gt-nt__item" style={rv(i + copies.length)}>
                {n.kind === "stop" ? (
                  <div className="gt-nt__stop">
                    <small>{n.lead}</small>
                    <div className="gt-nt__plate"><s>{n.old}</s></div>
                    {n.rest && <p><IconClock width={16} height={16} />{n.rest}</p>}
                  </div>
                ) : (
                  <div className="gt-nt__merge">
                    <svg viewBox="0 0 70 44" aria-hidden focusable="false">
                      <path className="dr" pathLength={1} d="M3 7h20c14 0 14 15 28 15" /><path className="dr" pathLength={1} d="M3 22h48" /><path className="dr" pathLength={1} d="M3 37h20c14 0 14-15 28-15" />
                      <path className="dr" pathLength={1} d="M51 22h12M57 16l6 6-6 6" /><circle cx="51" cy="22" r="3.5" />
                    </svg>
                    <p>{n.kind === "info" ? n.text : ""}</p>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}