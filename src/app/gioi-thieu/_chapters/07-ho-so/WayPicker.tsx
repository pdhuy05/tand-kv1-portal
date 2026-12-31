"use client";

import type { CSSProperties, ReactNode } from "react";
import "./ways.css";

/** Nét vẽ: pathLength=1 để mọi đường dùng chung một kiểu "vẽ dần" (dasharray 1), --k = thứ tự nét. */
const D = (d: string, k = 0) => <path key={`${k}-${d}`} d={d} pathLength={1} className="dr" style={{ "--k": k } as CSSProperties} />;

/** Bốn hình minh họa nét mảnh, theo đúng thứ tự trong filing.ways: trực tiếp · bưu điện · ủy quyền · trực tuyến. */
const ART: readonly ReactNode[] = [
  [D("M10 38 48 16 86 38Z", 0), D("M16 44H80", 1), D("M24 48V74M40 48V74M56 48V74M72 48V74", 2), D("M12 80H84M18 74H78", 3), D("M44 16v-6h8v6", 4)],
  [D("M12 30h72v44H12z", 0), D("M12 32l36 26 36-26", 1), D("M12 74l26-24M84 74 58 50", 2), D("M60 14h24v12H60z", 3)],
  [D("M21 36a9 9 0 1 0 18 0a9 9 0 1 0-18 0", 0), D("M57 36a9 9 0 1 0 18 0a9 9 0 1 0-18 0", 0), D("M13 78c0-17 34-17 34 0", 1), D("M49 78c0-17 34-17 34 0", 1), D("M40 14h16v20H40z", 2), D("M44 24l3 3 5-7", 3)],
  [D("M10 18h76v46H10z", 0), D("M34 80h28M48 64v16", 1), D("M33 41a15 15 0 1 0 30 0a15 15 0 1 0-30 0", 2), D("M33 41h30", 3), D("M48 26c-9 8-9 22 0 30c9-8 9-22 0-30", 3)],
];

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Chặng 1 · chọn hình thức nộp: bốn tấm đứng cạnh nhau; tấm đang chọn mở rộng (nền navy, hình vẽ nét vàng được vẽ lại, câu mô tả đầy đủ),
 * ba tấm còn lại thu hẹp với tên xoay dọc. Một đường "hồ sơ đi" có chấm chạy hai lượt dưới tấm đang chọn.
 * Trên điện thoại xếp thành hàng dọc, mô tả bung ra bên dưới tên.
 */
export default function WayPicker({ ways, labels, way, onPick }: { ways: readonly string[]; labels: readonly string[]; way: number; onPick: (i: number) => void }) {
  const cols = ways.map((_, i) => (i === way ? "2.8fr" : "1fr")).join(" ");
  return (
    <div className="gt-wp" role="group" aria-label="Hình thức nộp hồ sơ" style={{ "--cols": cols } as CSSProperties}>
      {ways.map((t, i) => {
        const on = way === i, label = labels[i] ?? `Cách ${i + 1}`;
        return (
          <button key={t} type="button" className="gt-wp__p" data-on={on} aria-pressed={on} onClick={() => onPick(i)}>
            <span className="gt-wp__no" aria-hidden>{pad(i + 1)}</span>
            <svg className="gt-wp__art" viewBox="0 0 96 96" aria-hidden focusable="false">{ART[Math.min(i, ART.length - 1)]}</svg>
            <span className="gt-wp__v" aria-hidden>{label}</span>
            <span className="gt-wp__sel">
              <strong>{label}</strong>
              <span className="gt-wp__tx">{t}</span>
              <span className="gt-wp__route" aria-hidden><i /><b /></span>
            </span>
          </button>
        );
      })}
    </div>
  );
}