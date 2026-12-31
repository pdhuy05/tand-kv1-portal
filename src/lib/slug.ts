/** Tạo đường dẫn không dấu từ tên: "Niêm Yết & Thông báo" → "niem-yet-thong-bao". Dùng chung cho form (xem trước) và API. */
export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")
    .slice(0, 40);