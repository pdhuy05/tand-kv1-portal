import type { BlockItem } from "./page";

// Mỗi ô "x,y,w,h" trên lưới 12 cột, hàng cao 60px (đo ở bề rộng 1200px)
const RAW: [id: string, name: string, slots: string][] = [
  ["focus", "Tiêu điểm trái", "0,0,8,10 8,0,4,5 8,5,4,5"],
  ["focus-r", "Tiêu điểm phải", "4,0,8,10 0,0,4,5 0,5,4,5"],
  ["top", "Trang nhất", "0,0,12,8 0,8,6,6 6,8,6,6"],
  ["bottom", "Chân trang lớn", "0,0,6,6 6,0,6,6 0,6,12,8"],
  ["cols3", "Ba cột", "0,0,4,6 4,0,4,6 8,0,4,6"],
  ["tall3", "Ba cột cao", "0,0,4,10 4,0,4,10 8,0,4,10"],
  ["center", "Giữa nổi bật", "3,0,6,10 0,0,3,10 9,0,3,10"],
  ["half", "Nửa và đôi", "0,0,6,10 6,0,6,5 6,5,6,5"],
  ["half-r", "Đôi và nửa", "6,0,6,10 0,0,6,5 0,5,6,5"],
  ["wide", "Rộng kèm cột hẹp", "0,0,9,10 9,0,3,5 9,5,3,5"],
  ["rail", "Lớn và hai dọc", "0,0,6,10 6,0,3,10 9,0,3,10"],
  ["rows3", "Ba dải ngang", "0,0,12,5 0,5,12,5 0,10,12,5"],
  ["stairs", "Bậc thang", "0,0,7,6 5,6,7,6 0,12,7,6"],
  ["duo", "Song song", "0,0,6,8 6,0,6,8"],
  ["lead", "Chính và phụ", "0,0,8,9 8,0,4,9"],
  ["lead-r", "Phụ và chính", "4,0,8,9 0,0,4,9"],
  ["full", "Toàn khung", "0,0,12,12"],
  ["quad", "Bốn ô", "0,0,6,6 6,0,6,6 0,6,6,6 6,6,6,6"],
  ["cols4", "Bốn cột", "0,0,3,8 3,0,3,8 6,0,3,8 9,0,3,8"],
  ["side3", "Lớn và ba nhỏ", "0,0,8,12 8,0,4,4 8,4,4,4 8,8,4,4"],
  ["headline", "Một trên ba", "0,0,12,8 0,8,4,5 4,8,4,5 8,8,4,5"],
  ["mosaic", "So le", "0,0,7,7 7,0,5,7 0,7,5,7 5,7,7,7"],
  ["mag5", "Tạp chí", "0,0,6,10 6,0,3,5 9,0,3,5 6,5,3,5 9,5,3,5"],
  ["two3", "Hai trên ba", "0,0,6,7 6,0,6,7 0,7,4,5 4,7,4,5 8,7,4,5"],
  ["heart", "Trung tâm", "3,0,6,10 0,0,3,5 0,5,3,5 9,0,3,5 9,5,3,5"],
  ["six", "Một lớn năm nhỏ", "0,0,8,10 8,0,4,5 8,5,4,5 0,10,4,5 4,10,4,5 8,10,4,5"],
];

export type Template = { id: string; name: string; slots: number[][] };
export const TEMPLATES: Template[] = RAW.map(([id, name, s]) => ({ id, name, slots: s.split(" ").map((b) => b.split(",").map(Number)) }));

/** Lặp mẫu cho đủ số card; nhóm cuối bị thiếu thì chia đều để không chừa lỗ trống */
export function applyTemplate(t: Template, ids: string[]): BlockItem[] {
  const size = t.slots.length;
  const height = Math.max(...t.slots.map(([, y, , h]) => y + h));
  return ids.map((cardId, i) => {
    const group = Math.floor(i / size);
    const rest = ids.length - group * size;
    const k = i % size;
    const top = group * height;
    if (rest >= size) {
      const [x, y, w, h] = t.slots[k];
      return { cardId, x, y: top + y, w, h };
    }
    const per = rest > 4 ? 3 : rest;
    const row = Math.floor(k / per);
    const inRow = Math.min(per, rest - row * per);
    const w = 12 / inRow;
    const h = inRow === 1 ? 10 : inRow === 2 ? 7 : 5;
    return { cardId, x: (k % per) * w, y: top + row * (rest > 4 ? 5 : h), w, h };
  });
}