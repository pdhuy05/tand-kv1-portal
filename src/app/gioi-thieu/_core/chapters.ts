/**
 * Danh mục chương DUY NHẤT của trang. Thanh điều hướng, tiêu đề chương, liên kết "Tiếp theo" và thứ tự cảnh 3D đều đọc từ đây:
 * thêm, bớt hay đổi chỗ một chương chỉ sửa ở đây (và thêm/bỏ khối <Chapter> tương ứng trong page.tsx).
 */
export const CHAPTERS = [
  { id: "gioi-thieu", label: "Giới thiệu" },
  { id: "lich-su", label: "Lịch sử" },
  { id: "dia-ban", label: "Địa bàn" },
  { id: "co-so", label: "Cơ sở" },
  { id: "to-chuc", label: "Tổ chức" },
  { id: "tham-quyen", label: "Thẩm quyền" },
  { id: "ho-so", label: "Nộp hồ sơ" },
] as const;

export type ChapterId = (typeof CHAPTERS)[number]["id"];

export const chapterIndex = (id: ChapterId) => CHAPTERS.findIndex((c) => c.id === id);
/** Số thứ tự hiển thị: "01" … "07" */
export const chapterNo = (id: ChapterId) => String(chapterIndex(id) + 1).padStart(2, "0");
export const chapterLabel = (id: ChapterId) => CHAPTERS[chapterIndex(id)].label;
export const nextChapter = (id: ChapterId) => CHAPTERS[chapterIndex(id) + 1] ?? null;