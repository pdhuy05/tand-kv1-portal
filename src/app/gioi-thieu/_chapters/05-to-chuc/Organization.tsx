"use client";

import { useEffect, useRef, useState } from "react";
import type { leaders as leadersData } from "@/config/gioi-thieu";
import Tilt from "@/app/gioi-thieu/_ui/Tilt";
import { ui } from "@/app/gioi-thieu/_core/store";

type Leaders = typeof leadersData;

/**
 * Chương 05. Sơ đồ khung dây trong cảnh 3D chung: Chánh án là điểm neo ở giữa, các Phó Chánh án là các nút nối với điểm neo,
 * các tòa chuyên trách là một cụm riêng. Chữ chia thành HAI KHUNG HÌNH, mỗi khung vừa một màn hình:
 * (1) Chánh án, (2) Phó Chánh án + tòa chuyên trách. Rê chuột / chạm / cuộn tới một mục thì nút tương ứng sáng lên.
 */
export default function Organization({ leaders }: { leaders: Leaders }) {
  const root = useRef<HTMLDivElement>(null);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    const els = Array.from(root.current?.querySelectorAll<HTMLElement>("[data-dep],[data-court],[data-chief]") ?? []);
    const io = new IntersectionObserver(
      (es) => {
        for (const e of es) {
          if (!e.isIntersecting) continue;
          const t = e.target as HTMLElement;
          ui.chief = t.hasAttribute("data-chief");
          ui.dep = t.dataset.dep !== undefined ? Number(t.dataset.dep) : -1;
          ui.court = t.dataset.court !== undefined ? Number(t.dataset.court) : -1;
        }
      },
      { rootMargin: "-44% 0px -46% 0px" },
    );
    els.forEach((e) => io.observe(e));
    return () => { io.disconnect(); ui.dep = -1; ui.court = -1; ui.chief = false; };
  }, []);

  const set = (k: "dep" | "court", v: number) => () => { ui[k] = v; if (k === "dep") ui.court = -1; else ui.dep = -1; ui.chief = false; };
  const { chief, deputies, courts } = leaders;
  const initials = chief.name.replace(/^(Ông|Bà)\s+/, "").split(/\s+/).map((w) => w[0]).slice(-2).join("");

  return (
    <div ref={root} className="gt-org">
      <div className="gt-frame gt-frame--chief">
        <figure className="gt-chief" data-chief data-reveal="up" onPointerEnter={() => { ui.chief = true; ui.dep = -1; ui.court = -1; }}>
          <Tilt className="gt-chief__photo" max={5}>
            {chief.photo && !broken ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={chief.photo} alt={chief.name} decoding="async" onError={() => setBroken(true)} />
            ) : (
              <span className="gt-chief__mono" aria-hidden>{initials}</span>
            )}
          </Tilt>
          <figcaption>
            <p className="gt-eyebrow">{chief.role}</p>
            <p className="gt-chief__name">{chief.name}</p>
            <p className="gt-chief__note">{chief.note}</p>
          </figcaption>
        </figure>
      </div>

      <div className="gt-frame gt-frame--lists">
        <div className="gt-dep">
          <p data-reveal="up" className="gt-eyebrow gt-dep__label">Các Phó Chánh án</p>
          <ol className="gt-deputies">
            {deputies.map(([n, r], i) => (
              <li key={n} data-dep={i} tabIndex={0} onPointerEnter={set("dep", i)} onFocus={set("dep", i)}>
                <span className="gt-deputies__i" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
                <b>{n}</b>
                <i>{r}</i>
              </li>
            ))}
          </ol>
        </div>

        <div className="gt-courts-wrap">
          <p data-reveal="up" className="gt-eyebrow">Các tòa chuyên trách (theo yêu cầu thực tiễn xét xử)</p>
          <ol className="gt-courts">
            {courts.map((c, i) => (
              <li key={c} data-court={i} tabIndex={0} onPointerEnter={set("court", i)} onFocus={set("court", i)}><b>{String(i + 1).padStart(2, "0")}</b>{c}</li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}