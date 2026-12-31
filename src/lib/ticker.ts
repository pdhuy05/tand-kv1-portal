import TickerItem from "@/models/TickerItem";
import AppFlag from "@/models/AppFlag";
import CaseCategory from "@/models/CaseCategory";

/** Chỉ nhận đường dẫn nội bộ (/...) hoặc http(s)://. Chặn javascript:, data: ... để không bị chèn mã độc qua link. */
export function cleanHref(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const v = String(raw ?? "").trim();
  if (!v) return { ok: true, value: "" };
  if (v.startsWith("/") && !v.startsWith("//")) return { ok: true, value: v };
  try {
    const u = new URL(v);
    if (u.protocol === "http:" || u.protocol === "https:") return { ok: true, value: u.toString() };
  } catch {}
  return { ok: false, error: "Link không hợp lệ. Dùng đường dẫn trong trang (vd: /gioi-thieu) hoặc địa chỉ đầy đủ bắt đầu bằng https://" };
}

/**
 * Nạp sẵn các mục giống dải tin cũ — CHỈ MỘT LẦN trong đời của hệ thống.
 *
 * Trước đây hàm này nạp lại mỗi khi bảng trống, nên xóa hết mục thì lần tải sau chúng lại hiện về.
 * Giờ có cờ "ticker.seeded": đã đánh dấu thì không bao giờ nạp lại, người quản trị xóa hết là hết
 * (dải tin ngoài trang công khai tự ẩn khi không còn mục nào).
 * Cờ được ghi bằng upsert nguyên tử, nên hai yêu cầu cùng lúc cũng chỉ một bên nạp.
 */
export async function ensureDefaultTicker() {
  let alreadyMarked = true;
  try {
    const prev = await AppFlag.findOneAndUpdate(
      { key: "ticker.seeded" },
      { $setOnInsert: { key: "ticker.seeded", value: true } },
      { upsert: true, new: false },
    );
    alreadyMarked = !!prev;
  } catch {
    return; // hai yêu cầu đụng nhau khi tạo cờ: bên kia sẽ lo việc nạp
  }
  if (alreadyMarked) return;

  // Lần đầu có cờ. Hệ thống cũ đã có sẵn mục (chưa có cờ) thì chỉ đánh dấu, không nạp thêm.
  if ((await TickerItem.estimatedDocumentCount()) > 0) return;

  const cats = await CaseCategory.find({ active: true }).sort({ order: 1, label: 1 }).lean<{ code: string; label: string }[]>();
  const texts = ["Dữ liệu từ {tu_ngay} đến {den_ngay}", "Cập nhật lần cuối {cap_nhat}", ...cats.map((c) => `${c.code}: ${c.label}`)];
  await TickerItem.insertMany(texts.map((text, order) => ({ text, href: "", order, active: true })));
}