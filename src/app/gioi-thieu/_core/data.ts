import { intro, sites, wardTable, special } from "@/config/gioi-thieu";
import { SOUTH } from "./south-data";

export type Group = { quan: string; so: string; rows: { w: string; o: string; stt: number }[] };

/** Gom các phường mới theo quận cũ, giữ nguyên thứ tự và nội dung bảng. */
export function buildGroups(table: typeof wardTable = wardTable): Group[] {
  const groups: Group[] = [];
  table.forEach(([w, q, o], i) => {
    let g = groups.find((x) => x.quan === q);
    if (!g) { g = { quan: q, so: q.replace(/\D/g, ""), rows: [] }; groups.push(g); }
    g.rows.push({ w, o, stt: i + 1 });
  });
  return groups;
}

export const groups = buildGroups();
export const wardCount = wardTable.length;
/** "Quận 1, Quận 3, Quận 4 cũ" — sinh từ bảng phường, không gõ tay. */
export const oldDistricts = groups.map((g) => g.quan.replace(/\s*cũ$/, "")).join(", ") + " cũ";

/**
 * Đối chiếu nội dung với nhau để lỗi nhập liệu lộ ra ngay khi phát triển (không chặn trang khi chạy thật):
 * số liệu hiển thị phải khớp dữ liệu gốc, phường của từng cơ sở phải có trong bảng, tỉnh thẩm quyền đặc biệt phải có trên bản đồ.
 */
export function checkIntegrity(): string[] {
  const out: string[] = [];
  const wards = new Set<string>(wardTable.map((r) => r[0]));
  const statOf = (re: RegExp) => intro.stats.find((s) => re.test(s.l));
  const pad = (n: number) => String(n).padStart(2, "0");

  const w = statOf(/phường/i); if (w && Number(w.n) !== wardCount) out.push(`Số liệu "${w.l}" ghi ${w.n} nhưng bảng phường có ${wardCount}.`);
  const s = statOf(/cơ sở/i); if (s && Number(s.n) !== sites.length) out.push(`Số liệu "${s.l}" ghi ${s.n} nhưng có ${pad(sites.length)} cơ sở.`);

  const seen = new Set<string>();
  for (const site of sites) for (const x of site.wards) {
    if (!wards.has(x)) out.push(`Cơ sở "${site.tag}" nêu phường "${x}" không có trong bảng phường.`);
    if (seen.has(x)) out.push(`Phường "${x}" được gán cho nhiều hơn một cơ sở.`);
    seen.add(x);
  }
  for (const x of wards) if (!seen.has(x)) out.push(`Phường "${x}" chưa thuộc cơ sở nào.`);

  const known = new Set(SOUTH.provinces.map((p) => p.name));
  for (const x of new Set([...special.bankruptcy, ...special.ip])) if (!known.has(x)) out.push(`Tỉnh "${x}" không có trên bản đồ 3D (chỉ hiện trong danh sách).`);
  return out;
}