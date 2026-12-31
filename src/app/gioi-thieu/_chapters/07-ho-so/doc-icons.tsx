import type { ComponentType, SVGProps } from "react";

export type Svg = ComponentType<SVGProps<SVGSVGElement>>;

/* ---------- Biểu tượng riêng của phiếu (cùng nét 1.6, viền tròn như bộ Icons chung) ---------- */
const ic = (p: SVGProps<SVGSVGElement>) => ({ width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true, focusable: false, ...p });
export const IdCard: Svg = (p) => <svg {...ic(p)}><rect x="3" y="5" width="18" height="14" rx="1.5" /><circle cx="8.5" cy="11" r="2" /><path d="M5.8 16c.5-1.6 4.9-1.6 5.4 0M14 10h4.5M14 14h3.5" /></svg>;
export const FormPen: Svg = (p) => <svg {...ic(p)}><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4M10 12h5M10 16h3" /></svg>;
export const Folder: Svg = (p) => <svg {...ic(p)}><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path d="M3 11h18" /></svg>;
export const Ribbon: Svg = (p) => <svg {...ic(p)}><circle cx="12" cy="9" r="5" /><path d="m9 13.5-1 7.5 4-2 4 2-1-7.5M10.3 9l1.2 1.2 2.3-2.6" /></svg>;
export const Redo: Svg = (p) => <svg {...ic(p)}><path d="M20 11a8 8 0 1 0-2.4 5.7M20 4v7h-7" /></svg>;
/** Biểu tượng theo thứ tự bốn giấy tờ trong filing.docs; nếu thêm giấy tờ thì dùng biểu tượng cuối. */
export const DOC_ICONS: readonly Svg[] = [IdCard, FormPen, Folder, Ribbon];