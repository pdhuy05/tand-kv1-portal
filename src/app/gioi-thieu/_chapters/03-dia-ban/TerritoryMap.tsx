import type { CSSProperties } from "react";
import type { Group } from "@/app/gioi-thieu/_core/data";

/**
 * Sơ đồ địa bàn dạng "khối tổ ong" isometric. Mười phường mới hợp thành MỘT khối liền (ba quận cũ hợp nhất thành Tòa án Khu vực 1);
 * mỗi quận cũ là một vùng màu. Mỗi tòa án cũ là một cột mốc đứng trên đúng ô phường của nó, mang tên mới sau hợp nhất:
 * tòa Quận 1 → Trụ sở chính, tòa Quận 3 → Cơ sở 1, tòa Quận 4 → Cơ sở 2 (đổi ở COURTS bên dưới nếu thông tin thay đổi).
 * Vị trí các ô chỉ để tạo hình, KHÔNG thể hiện vị trí hay ranh giới thực tế. Hình minh họa (aria-hidden);
 * thao tác chính qua danh sách nút bên dưới. Kiểu dáng nằm trong _styles/21-system-territory-map.css (.gt-tmap*).
 */
const S = 64, K = 0.58, GAP = 3, BASE = 17, LIFT = 15, W = 560, H = 472;
const SQ3 = Math.sqrt(3);

/* Toạ độ hex (q, r) cho từng nhóm theo thứ tự groups (Q.1, Q.3, Q.4): ba cụm kề nhau thành một khối đặc. Phần dư dùng cho dữ liệu lớn hơn. */
const SLOTS: [number, number][][] = [
  [[1, -1], [1, 0], [2, -1], [2, -2]],
  [[-1, 0], [-1, 1], [0, 0]],
  [[0, 1], [0, 2], [1, 1]],
];
/** Tòa án sau hợp nhất: ô phường nơi tòa đặt, tên mới, và vị trí (chỉ số trong SLOTS của nhóm) để cột mốc không che tên ô khác. */
const COURTS: { ward: string; name: string; main?: boolean; slot: number }[] = [
  { ward: "Bến Thành", name: "Trụ sở chính", main: true, slot: 3 },
  { ward: "Xuân Hòa", name: "Cơ sở 1", slot: 0 },
  { ward: "Xóm Chiếu", name: "Cơ sở 2", slot: 1 },
];
const SPARE: [number, number][] = [[2, 0], [3, -2], [-1, 2], [-2, 1], [1, 2]];
const TINT = ["#f4e7c8", "#dbe6f5", "#e2e6ee"], SOLID = ["#c9a14f", "#3f6fb0", "#34466e"], EDGE = ["#d9c08a", "#b4c7e3", "#c3cad8"], SIDE = ["#b58a3a", "#4a78b8", "#3a4d78"];

const vtx = (cx: number, cy: number, r: number) =>
  Array.from({ length: 6 }, (_, i) => { const a = (Math.PI / 180) * 60 * i; return [cx + r * Math.cos(a), cy + K * r * Math.sin(a)] as const; });
const pts = (v: readonly (readonly [number, number])[]) => v.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
/** Ba mặt bên nhìn thấy được (phải, trước, trái) của lăng trụ cao h. */
const sides = (cx: number, cy: number, r: number, h: number) => {
  const v = vtx(cx, cy, r);
  return [0, 1, 2].map((i) => pts([v[i], v[i + 1], [v[i + 1][0], v[i + 1][1] + h], [v[i][0], v[i][1] + h]]));
};

const lines = (name: string): string[] => {
  if (name.length <= 9) return [name];
  const parts = name.split(" "); let best = [name], gap = 99;
  for (let i = 1; i < parts.length; i++) { const a = parts.slice(0, i).join(" "), b = parts.slice(i).join(" "), d = Math.abs(a.length - b.length); if (d < gap) { gap = d; best = [a, b]; } }
  return best;
};

type Tile = { gi: number; w: string; x: number; y: number };

export default function TerritoryMap({ groups, sel, onPick }: { groups: Group[]; sel: number; onPick: (i: number) => void }) {
  /* vị trí ô: axial → isometric (dẹt theo K), rồi căn cả khối vào giữa khung */
  let spare = 0;
  const raw: Tile[] = groups.flatMap((g, gi) => {
    /* ô có tòa án được đặt vào vị trí định sẵn, các ô còn lại lấp chỗ trống theo thứ tự */
    const slots = SLOTS[gi] ?? [], pin = COURTS.find((c) => g.rows.some((r) => r.w === c.ward));
    const order: (number | null)[] = g.rows.map(() => null);
    if (pin && pin.slot < g.rows.length) order[g.rows.findIndex((r) => r.w === pin.ward)] = pin.slot;
    const free = slots.map((_, k) => k).filter((k) => k !== pin?.slot && k < g.rows.length);
    return g.rows.map((r, i) => {
      const k = order[i] ?? free.shift();
      const [q, rr] = (k != null ? slots[k] : undefined) ?? SPARE[spare++ % SPARE.length];
      return { gi, w: r.w, x: S * 1.5 * q * (1 + GAP / 60), y: S * SQ3 * (rr + q / 2) * K * (1 + GAP / 60) };
    });
  });
  const hh = K * S * (SQ3 / 2);
  const x0 = Math.min(...raw.map((t) => t.x)) - S, x1 = Math.max(...raw.map((t) => t.x)) + S;
  const y0 = Math.min(...raw.map((t) => t.y)) - hh, y1 = Math.max(...raw.map((t) => t.y)) + hh + BASE;
  const CX = W / 2, CY = 266, ox = CX - (x0 + x1) / 2, oy = CY - (y0 + y1) / 2;
  const tiles = raw.map((t) => ({ ...t, x: t.x + ox, y: t.y + oy })).sort((a, b) => a.y - b.y);
  const top = y0 + oy, bot = y1 + oy, mid = (x0 + x1) / 2 + ox;
  const R = S - GAP;

  /* tòa án của từng quận: ô đặt tòa, tên mới; nhãn đặt ngoài khối (Q.1 phải-trên, Q.3 trái-trên, Q.4 phía dưới-trái) nối về ô đó bằng đường mảnh nằm DƯỚI các ô */
  const TAGPOS: [number, number][] = [[mid - 50, top - 76], [24, top - 66], [24, bot - 14]];
  const info = groups.map((g, gi) => {
    const court = COURTS.find((c) => g.rows.some((r) => r.w === c.ward));
    const tile = court ? tiles.find((t) => t.gi === gi && t.w === court.ward) : undefined;
    const ts = tiles.filter((t) => t.gi === gi), [x, y] = TAGPOS[gi] ?? [24, 24];
    const tx = tile?.x ?? ts.reduce((a, t) => a + t.x, 0) / ts.length, ty = tile?.y ?? ts.reduce((a, t) => a + t.y, 0) / ts.length;
    return { court, tx, ty, x, y, lx: gi === 1 ? x + 70 : x + 140, ly: gi === 1 ? y + 44 : y + 22 };
  });

  return (
    <svg className="gt-tmap" viewBox={`0 0 ${W} ${H}`} aria-hidden focusable="false">
      <defs>
        <linearGradient id="gt-tm-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#e3c27a" stopOpacity=".42" /><stop offset="1" stopColor="#e3c27a" stopOpacity="0" /></linearGradient>
        <radialGradient id="gt-tm-floor" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#8a6512" stopOpacity=".26" /><stop offset="1" stopColor="#8a6512" stopOpacity="0" /></radialGradient>
        <radialGradient id="gt-tm-vig" cx="50%" cy="46%" r="75%"><stop offset=".55" stopColor="#faf8f3" stopOpacity="0" /><stop offset="1" stopColor="#e9e3d3" stopOpacity=".65" /></radialGradient>
        {SOLID.map((c, i) => (
          <linearGradient key={i} id={`gt-tm-g${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c} stopOpacity=".82" /><stop offset="1" stopColor={c} /></linearGradient>
        ))}
      </defs>

      <rect className="gt-tmap__bg" x="0.5" y="0.5" width={W - 1} height={H - 1} />
      <g className="gt-tmap__dots">{Array.from({ length: 12 * 10 }, (_, i) => <circle key={i} cx={22 + (i % 12) * 47.4} cy={24 + Math.floor(i / 12) * 49} r="1.3" />)}</g>
      <rect className="gt-tmap__vig" x="0.5" y="0.5" width={W - 1} height={H - 1} fill="url(#gt-tm-vig)" />

      {/* Sàn: vòng elip đồng tâm (isometric) + bóng đổ dưới khối */}
      <g className="gt-tmap__floor">
        <ellipse className="sh" cx={mid} cy={bot - 6} rx="190" ry="52" fill="url(#gt-tm-floor)" />
        <ellipse cx={mid} cy={bot - 8} rx="196" ry="52" /><ellipse cx={mid} cy={bot - 8} rx="240" ry="66" />
      </g>

      <g className="gt-tmap__leads">
        {groups.map((g, gi) => <line key={g.quan} className="lead" data-on={sel === gi} style={{ "--side": SIDE[gi % 3] } as CSSProperties} x1={info[gi].lx} y1={info[gi].ly} x2={info[gi].tx} y2={info[gi].ty} />)}
      </g>

      <g className="gt-tmap__blob">
        {tiles.map((t) => {
          const gi = t.gi, col = gi % 3, on = sel === gi, ls = lines(t.w);
          const base = sides(t.x, t.y, R, BASE), ext = sides(t.x, t.y, R, LIFT);
          return (
            <g key={`${gi}-${t.w}`} className="gt-tmap__hex" data-on={on} onClick={() => onPick(gi)} style={{ "--side": SIDE[col], "--tint": TINT[col], "--edge": EDGE[col] } as CSSProperties}>
              <g className="base">{base.map((p, i) => <polygon key={i} className={`f f${i}`} points={p} />)}</g>
              <g className="lift">
                <g className="ext">{ext.map((p, i) => <polygon key={i} className={`f f${i}`} points={p} />)}</g>
                <polygon className="top" points={pts(vtx(t.x, t.y, R))} />
                <polygon className="fill" points={pts(vtx(t.x, t.y, R))} fill={`url(#gt-tm-g${col})`} />
                <polygon className="inner" points={pts(vtx(t.x, t.y, R * 0.8))} />
                <text y={t.y - (ls.length - 1) * 6.5 + 4 + (COURTS.some((c) => c.ward === t.w) ? 13 : 0)}>{ls.map((s, k) => <tspan key={k} x={t.x} dy={k === 0 ? 0 : 13}>{s}</tspan>)}</text>
              </g>
            </g>
          );
        })}
      </g>

      {/* Cột mốc tòa án: đứng trên ô phường có tòa; theo ô nâng lên khi quận đang được chọn */}
      {info.map((f, gi) => f.court && (
        <g key={`p${gi}`} className="gt-tmap__pin" data-on={sel === gi} data-main={!!f.court.main} transform={`translate(${f.tx.toFixed(1)},${(f.ty - 12).toFixed(1)})`}>
          <g className="lift">
            <ellipse className="sh" cy="2" rx={f.court.main ? 13 : 10} ry="3.6" />
            <line className="stem" y1="0" y2={f.court.main ? -38 : -32} />
            <g transform={`translate(0,${f.court.main ? -38 : -32})`}>
              {f.court.main && <><circle className="r" r="18" /><circle className="r r2" r="18" /></>}
              <circle className="pin" r={f.court.main ? 18 : 14.5} />
              <circle className="pin-in" r={f.court.main ? 14.5 : 11.5} />
              <path transform={`scale(${f.court.main ? 0.72 : 0.58})`} d="M-9 7h18M-7.5 7V-3M-2.5 7V-3M2.5 7V-3M7.5 7V-3M-10.5 -3h21L0 -12z" fill="none" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" />
            </g>
          </g>
        </g>
      ))}

      {/* Nhãn quận: dòng 1 = quận cũ + số phường; dòng 2 = tòa án sau hợp nhất */}
      {groups.map((g, gi) => (
        <g key={g.quan} className="gt-tmap__tag" onClick={() => onPick(gi)} data-on={sel === gi} data-main={!!info[gi].court?.main} style={{ "--side": SIDE[gi % 3] } as CSSProperties} transform={`translate(${info[gi].x},${info[gi].y})`}>
          <rect width="140" height="44" /><rect className="mark" width="4" height="44" />
          <text x="16" y="19">Q.{g.so}</text><text className="n" x="128" y="19">{String(g.rows.length).padStart(2, "0")} phường</text>
          {info[gi].court && <text className="c" x="16" y="35">{info[gi].court!.name.toUpperCase()}</text>}
        </g>
      ))}
    </svg>
  );
}
