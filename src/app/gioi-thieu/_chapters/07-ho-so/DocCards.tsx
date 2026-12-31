"use client";

import type { CSSProperties } from "react";
import { DOC_ICONS, Redo } from "./doc-icons";
import "./docs.css";

const pad = (n: number) => String(n).padStart(2, "0");

type Props = {
  docs: readonly { title: string; detail: string }[];
  done: Record<number, boolean>;
  onToggle: (i: number, on: boolean) => void;
  onClear: () => void;
};

/**
 * Chặng 2 · chuẩn bị giấy tờ: mỗi giấy tờ là MỘT TỜ GIẤY (lưới 2×2). Chạm vào thì tờ giấy nhích lên, ghim kẹp rơi xuống, tick được vẽ, số lớn đặc màu.
 * Vòng đo tiến độ ở đầu. Đủ giấy tờ thì hai sợi dây buộc cắt ngang khe giữa các tờ (như buộc một bộ hồ sơ) và vòng đo chuyển vàng.
 * Cùng trạng thái `done` với phiếu ở chặng 4 và với cảnh 3D: tờ nào được đánh dấu thì bay vào bìa hồ sơ bên cạnh.
 */
export default function DocCards({ docs, done, onToggle, onClear }: Props) {
  const total = docs.length;
  const count = docs.filter((_, i) => done[i]).length;
  const complete = total > 0 && count === total;
  const p = total ? count / total : 0;

  return (
    <div className="gt-dc" data-done={complete}>
      <div className="gt-dc__top">
        <div className="gt-dc__gauge" role="progressbar" aria-label="Tiến độ chuẩn bị hồ sơ" aria-valuemin={0} aria-valuemax={total} aria-valuenow={count}>
          <svg viewBox="0 0 80 80" aria-hidden focusable="false">
            <circle className="tr" cx="40" cy="40" r="34" />
            <circle className="fg" cx="40" cy="40" r="34" pathLength={1} style={{ "--p": p } as CSSProperties} />
          </svg>
          <span aria-hidden><b>{count}</b>/{total}</span>
        </div>
        <div className="gt-dc__say" aria-live="polite">
          <p className="gt-dc__count">Đã có {count}/{total}</p>
          <p>{complete ? "Bạn đã đánh dấu đủ giấy tờ trong danh sách." : "Chạm vào từng giấy tờ khi bạn đã có."}<span className="gt-fj__fx"> Mỗi tờ bạn đánh dấu sẽ bay vào bộ hồ sơ 3D bên cạnh.</span></p>
        </div>
      </div>

      <ul className="gt-dc__grid">
        {docs.map((d, i) => {
          const on = !!done[i], Icon = DOC_ICONS[Math.min(i, DOC_ICONS.length - 1)];
          return (
            <li key={d.title}>
              <label className="gt-dc__sheet" data-on={on}>
                <input type="checkbox" checked={on} onChange={(e) => onToggle(i, e.target.checked)} />
                <svg className="gt-dc__clip" viewBox="0 0 24 56" aria-hidden focusable="false"><path d="M8 40V12a6 6 0 0 1 12 0v32a9 9 0 0 1-18 0V16" /></svg>
                <span className="gt-dc__no" aria-hidden>{pad(i + 1)}</span>
                <span className="gt-dc__ic" aria-hidden><Icon width={26} height={26} /></span>
                <span className="gt-dc__tx"><b>{d.title}</b>{d.detail && <small>{d.detail}</small>}</span>
                <span className="gt-dc__tick" aria-hidden><svg viewBox="0 0 32 32" focusable="false"><circle cx="16" cy="16" r="13" /><path d="M9.5 16.5l4.5 4.5 8.5-9.5" /></svg></span>
              </label>
            </li>
          );
        })}
        <i className="gt-dc__strap gt-dc__strap--h" aria-hidden /><i className="gt-dc__strap gt-dc__strap--v" aria-hidden /><i className="gt-dc__knot" aria-hidden />
      </ul>

      {count > 0 && (
        <button type="button" className="gt-tkx__reset gt-dc__clear" onClick={onClear}><span className="ring"><Redo width={17} height={17} /></span>Bỏ chọn tất cả</button>
      )}
    </div>
  );
}