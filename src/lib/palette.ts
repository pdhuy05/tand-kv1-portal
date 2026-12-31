// Màu nhận diện cho từng loại án (chấm màu ở bộ lọc và bảng kết quả).
// Trong DB lưu mã màu hex dạng "#rrggbb" — quản trị viên chọn màu tùy ý.
// Dữ liệu cũ lưu tên màu ("sky", "rose"...) vẫn đọc được: resolveColor() tự đổi sang hex.

/** Màu gợi ý để bấm chọn nhanh (người dùng vẫn có thể chọn bất kỳ màu nào khác). */
export const PRESET_COLORS: { hex: string; name: string }[] = [
  { hex: "#f43f5e", name: "Đỏ hồng" },
  { hex: "#f97316", name: "Cam" },
  { hex: "#f59e0b", name: "Cam vàng" },
  { hex: "#84cc16", name: "Xanh chanh" },
  { hex: "#10b981", name: "Xanh lá" },
  { hex: "#14b8a6", name: "Xanh ngọc" },
  { hex: "#06b6d4", name: "Xanh cyan" },
  { hex: "#0ea5e9", name: "Xanh dương" },
  { hex: "#6366f1", name: "Chàm" },
  { hex: "#8b5cf6", name: "Tím" },
  { hex: "#d946ef", name: "Hồng tím" },
  { hex: "#94a3b8", name: "Xám" },
];

export const DEFAULT_COLOR = "#94a3b8";

// Tên màu cũ (bảng màu cố định trước đây) → mã hex tương ứng
const LEGACY_COLORS: Record<string, string> = {
  rose: "#f43f5e",
  sky: "#0ea5e9",
  fuchsia: "#d946ef",
  amber: "#f59e0b",
  emerald: "#10b981",
  indigo: "#6366f1",
  teal: "#14b8a6",
  violet: "#8b5cf6",
  orange: "#f97316",
  cyan: "#06b6d4",
  lime: "#84cc16",
  slate: "#94a3b8",
};

/** Chuẩn hóa mã hex: nhận "abc", "#abc", "#AABBCC"... → "#aabbcc". Không hợp lệ → null. */
export function normalizeHex(input: string): string | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim());
  if (!m) return null;
  let h = m[1].toLowerCase();
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return `#${h}`;
}

/** Đổi giá trị màu lưu trong DB (hex hoặc tên màu cũ) thành hex để hiển thị. Không rõ → xám. */
export function resolveColor(value?: string | null): string {
  if (!value) return DEFAULT_COLOR;
  return LEGACY_COLORS[value] ?? (value.startsWith("#") ? normalizeHex(value) : null) ?? DEFAULT_COLOR;
}

/** Kiểm tra dữ liệu gửi lên API: chấp nhận "#rgb", "#rrggbb" hoặc tên màu cũ. Trả về hex chuẩn hoặc null. */
export function parseColor(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (LEGACY_COLORS[value]) return LEGACY_COLORS[value];
  return /^#/.test(value) ? normalizeHex(value) : null;
}

/** Độ sáng tương đối (0 = đen, 1 = trắng) — dùng để cảnh báo màu quá tối/quá sáng. */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}