"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { hasFinePointer, prefersReducedMotion } from "@/app/gioi-thieu/_core/env";
import { IconInfo, IconPin } from "@/app/gioi-thieu/_ui/Icons";
import { DOC_ICONS, Redo, type Svg } from "./doc-icons";
import { useReveal } from "./use-reveal";
import "./ticket.css";

const TITLE = "Nhận phiếu của bạn";
const LEAD = "Phiếu tóm tắt lựa chọn ở trên. Đủ giấy tờ thì phiếu được đóng dấu.";
const LEGAL = "Phiếu chỉ giúp bạn tự kiểm tra, không phải xác nhận của Tòa án.";

const pad = (n: number) => String(n).padStart(2, "0");
const clamp = (v: number) => Math.max(-1, Math.min(1, v));

const SEAL_INK = "gt-tkx-ink";

/** Dấu "ĐÃ TỰ KIỂM TRA n/n": chữ chạy vòng bằng từng ký tự xoay (hiển thị đồng nhất mọi trình duyệt). Mực xanh, không dùng quốc huy hay dấu đỏ của cơ quan nhà nước. */
function Stamp({ on, total }: { on: boolean; total: number }) {
  const chars = Array.from(`ĐÃ TỰ KIỂM TRA ${total}/${total} • ĐÃ TỰ KIỂM TRA ${total}/${total} • `);
  return (
    <svg className="gt-tkx__stamp" data-on={on} viewBox="0 0 140 140" aria-hidden focusable="false">
      <defs>
        <filter id={SEAL_INK} x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="4" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="1.8" />
        </filter>
      </defs>
      <g className="ph">
        <circle cx="70" cy="70" r="64" /><circle cx="70" cy="70" r="43" /><path d="M54 72l11 11 22-25" />
      </g>
      <g className="ink" filter={`url(#${SEAL_INK})`}>
        <circle className="pulse" cx="70" cy="70" r="64" />
        <circle className="r1" cx="70" cy="70" r="64" />
        <circle className="r2" cx="70" cy="70" r="43" />
        {chars.map((ch, i) => (
          <text key={i} x="70" y="19" textAnchor="middle" transform={`rotate(${(i * 360) / chars.length} 70 70)`}>{ch}</text>
        ))}
        <path className="tick" d="M52 64l10 10 20-23" />
        <text className="big" x="70" y="97" textAnchor="middle">{total}/{total}</text>
      </g>
    </svg>
  );
}

type Props = {
  /** Số chương hiển thị ("07"), lấy từ chapters.ts */
  no: string;
  way: { label: string; Icon: Svg };
  /** Tên ngắn của từng giấy tờ, theo thứ tự trong filing.docs */
  docs: readonly string[];
  done: Record<number, boolean>;
  address: string;
  onToggle: (i: number, on: boolean) => void;
  onReset: () => void;
};

/**
 * Chặng 4 · "Nhận phiếu của bạn": phần mở đầu kiểu tạp chí + MỘT TÀI LIỆU số hóa làm trung tâm.
 * Danh sách giấy tờ trên phiếu đánh dấu được thật và đồng bộ với chặng 2 (cùng một state ở Filing.tsx), nên cảnh 3D bên cạnh cũng chạy theo.
 * Đủ giấy tờ → thanh tiến độ đầy, sợi nối chạm tới "Nơi nộp", dấu "ĐÃ TỰ KIỂM TRA n/n" đóng xuống. Bỏ chọn một mục thì mọi thứ gỡ ra.
 * Chuyển động: hiện dần khi cuộn tới (một lần), nghiêng 3D nhẹ theo chuột (chỉ khi có chuột, tắt khi giảm chuyển động), thị sai nhẹ theo cuộn.
 * Phiếu chỉ giúp tự kiểm tra, không phải xác nhận của Tòa án.
 */
export default function Ticket({ no, way, docs, done, address, onToggle, onReset }: Props) {
  const total = docs.length;
  const count = docs.filter((_, i) => done[i]).length;
  const complete = total > 0 && count === total;
  const p = total ? count / total : 0;

  const [heroRef, heroPhase] = useReveal<HTMLDivElement>(0.35);
  const [stageRef, stagePhase] = useReveal<HTMLDivElement>(0.12);
  const [spin, setSpin] = useState(false);
  const raf = useRef(0);
  const spinTimer = useRef(0);

  /* Thị sai theo cuộn: --sp (−1…1) = vị trí tài liệu so với giữa màn hình; chỉ cập nhật khi tài liệu đang nằm trong màn hình. */
  useEffect(() => {
    const el = stageRef.current;
    if (!el || prefersReducedMotion() || typeof IntersectionObserver === "undefined") return;
    let visible = false, frame = 0;
    const calc = () => {
      frame = 0;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--sp", clamp(((r.top + r.height / 2) - window.innerHeight / 2) / window.innerHeight).toFixed(3));
    };
    const tick = () => { if (visible && !frame) frame = requestAnimationFrame(calc); };
    const io = new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); tick(); });
    io.observe(el);
    window.addEventListener("scroll", tick, { passive: true });
    return () => { io.disconnect(); window.removeEventListener("scroll", tick); if (frame) cancelAnimationFrame(frame); };
  }, [stageRef]);

  useEffect(() => () => { window.clearTimeout(spinTimer.current); if (raf.current) cancelAnimationFrame(raf.current); }, []);

  /* Nghiêng 3D theo chuột. Chỉ ghi biến CSS --tx/--ty (−1…1) lên khung; không cập nhật state nên không render lại. */
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || !hasFinePointer() || prefersReducedMotion() || raf.current) return;
    const el = e.currentTarget, x = e.clientX, y = e.clientY;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--tx", clamp(((x - r.left) / r.width - 0.5) * 2).toFixed(3));
      el.style.setProperty("--ty", clamp(((y - r.top) / r.height - 0.5) * 2).toFixed(3));
      el.dataset.hot = "1";
    });
  };
  const onLeave = (e: PointerEvent<HTMLDivElement>) => {
    if (raf.current) { cancelAnimationFrame(raf.current); raf.current = 0; }
    const el = e.currentTarget;
    el.style.setProperty("--tx", "0"); el.style.setProperty("--ty", "0");
    delete el.dataset.hot;
  };

  const reset = () => {
    onReset();
    setSpin(true);
    window.clearTimeout(spinTimer.current);
    spinTimer.current = window.setTimeout(() => setSpin(false), 800);
  };

  const rv = (i: number): CSSProperties => ({ "--i": i }) as CSSProperties;

  return (
    <div className="gt-tkx">
      {/* ---------- Phần mở đầu: số lớn làm nền + tiêu đề tách chữ + đường kẻ được vẽ dần ---------- */}
      <header className="gt-tkx__hero" data-phase={heroPhase} ref={heroRef}>
        <span className="gt-tkx__no" aria-hidden>{no}</span>
        <i className="gt-tkx__rule" aria-hidden />
        <h3 className="gt-tkx__title" aria-label={TITLE}>
          {TITLE.split(" ").map((w, i) => (
            <span key={i} aria-hidden><span className="gt-tkx__w"><span style={rv(i)}>{w}</span></span>{" "}</span>
          ))}
        </h3>
        <p className="gt-tkx__lead">{LEAD}</p>
      </header>

      {/* ---------- Tài liệu ---------- */}
      <div className="gt-tkx__stage" data-phase={stagePhase} ref={stageRef} onPointerMove={onMove} onPointerLeave={onLeave}>
        <div className="gt-tkx__tilt">
          <i className="gt-tkx__cast" aria-hidden />
          <i className="gt-tkx__sheet gt-tkx__sheet--b" aria-hidden />
          <i className="gt-tkx__sheet gt-tkx__sheet--a" aria-hidden />

          <article className="gt-tkx__doc" data-done={complete} aria-label="Phiếu tự kiểm tra hồ sơ">
            <div className="gt-tkx__paper" data-done={complete}>
              {/* dấu góc trang: chỉ để trang trí, vẽ dần khi hiện */}
              <i className="gt-tkx__mk gt-tkx__mk--tl" aria-hidden /><i className="gt-tkx__mk gt-tkx__mk--tr" aria-hidden />
              <i className="gt-tkx__mk gt-tkx__mk--br" aria-hidden /><i className="gt-tkx__mk gt-tkx__mk--bl" aria-hidden />

              <div className="gt-tkx__body">
                <div className="gt-tkx__head gt-tkx__rv" style={rv(0)}>
                  <h4>Phiếu tự kiểm tra hồ sơ</h4>
                  <Stamp on={complete} total={total} />
                </div>
                <i className="gt-tkx__hr" aria-hidden />

                <div className="gt-tkx__secs" style={{ "--fill": `${(p * 100).toFixed(1)}%` } as CSSProperties}>
                  {/* Hình thức nộp */}
                  <section className="gt-tkx__sec gt-tkx__rv" data-reached="true" style={{ ...rv(1), "--seg": "100%" } as CSSProperties}>
                    <h5>Hình thức nộp</h5>
                    <p className="gt-tkx__way"><way.Icon width={22} height={22} />{way.label}</p>
                  </section>

                  {/* Giấy tờ */}
                  <section className="gt-tkx__sec gt-tkx__rv" data-reached={count > 0} style={{ ...rv(2), "--seg": "var(--fill)" } as CSSProperties}>
                    <h5>Giấy tờ ({count}/{total})</h5>
                    <div className="gt-tkx__meter" data-done={complete}>
                      <p aria-live="polite"><b>{count}/{total}</b> giấy tờ đã kiểm tra<span>{Math.round(p * 100)}%</span></p>
                      <div className="gt-tkx__track" role="progressbar" aria-label="Tiến độ tự kiểm tra" aria-valuemin={0} aria-valuemax={total} aria-valuenow={count}>
                        <i style={{ "--p": p } as CSSProperties} />
                      </div>
                    </div>
                    <ol className="gt-tkx__list">
                      {docs.map((t, i) => {
                        const on = !!done[i], Icon = DOC_ICONS[Math.min(i, DOC_ICONS.length - 1)];
                        return (
                          <li key={t} className="gt-tkx__item gt-tkx__rv" style={rv(3 + i)}>
                            <label className="gt-tkx__row" data-on={on}>
                              <input type="checkbox" checked={on} onChange={(e) => onToggle(i, e.target.checked)} />
                              <span className="gt-tkx__n" aria-hidden>{pad(i + 1)}</span>
                              <span className="gt-tkx__chk" aria-hidden>
                                <svg viewBox="0 0 32 32" focusable="false"><circle className="ring" cx="16" cy="16" r="13" /><path className="tick" d="M9.5 16.5l4.5 4.5 8.5-9.5" /></svg>
                              </span>
                              <span className="gt-tkx__ic" aria-hidden><Icon /></span>
                              <span className="gt-tkx__nm">{t}</span>
                              <span className="gt-tkx__st" aria-hidden>{on ? "Đã kiểm tra" : "Chưa kiểm tra"}</span>
                            </label>
                          </li>
                        );
                      })}
                    </ol>
                  </section>

                  {/* Nơi nộp */}
                  <section className="gt-tkx__sec gt-tkx__rv" data-reached={complete} style={rv(3 + total)}>
                    <h5>Nơi nộp</h5>
                    <div className="gt-tkx__place" data-reached={complete}>
                      <span className="gt-tkx__pin" aria-hidden><IconPin width={22} height={22} /></span>
                      <p>{address}</p>
                    </div>
                  </section>
                </div>
              </div>

              {/* cuống phiếu: làm lại + trạng thái hoàn thành */}
              <div className="gt-tkx__stub">
                <button type="button" className="gt-tkx__reset" data-spin={spin} onClick={reset}>
                  <span className="ring"><Redo width={17} height={17} /></span>Làm lại
                </button>
                <span className="gt-tkx__slot" aria-live="polite">
                  {complete && <span className="gt-tkx__chip">ĐÃ TỰ KIỂM TRA {count}/{total}</span>}
                </span>
              </div>
            </div>

            {/* lưu ý pháp lý: khu vực chân tài liệu riêng */}
            <footer className="gt-tkx__legal gt-tkx__rv" style={rv(4 + total)}>
              <IconInfo width={20} height={20} />
              <p>{LEGAL}</p>
            </footer>
          </article>
        </div>
      </div>
    </div>
  );
}