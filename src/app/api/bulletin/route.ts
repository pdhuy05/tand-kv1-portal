import { connectDB } from "@/lib/db";
import BulletinCategory from "@/models/BulletinCategory";
import BulletinCard from "@/models/BulletinCard";
import { mediaUrl } from "@/lib/media";
export const dynamic = "force-dynamic";

// GET /api/bulletin — công khai: danh mục đang bật + card đang bật, cho trang /ban-tin
export async function GET() {
  await connectDB();
  const [categories, cards] = await Promise.all([
    BulletinCategory.find({ active: true }).sort({ order: 1, createdAt: 1 }).lean(),
    // Thẻ đã quá hạn (expiresAt) tự ẩn; không đặt hạn (null / thiếu) thì hiện mãi
    BulletinCard.find({ active: true, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] }).sort({ order: 1, createdAt: -1 }).lean(),
  ]);
  // Khẩn lên trước, rồi đến thẻ ghim; còn lại giữ nguyên thứ tự cũ (sort ổn định)
  const rank = (c: { priority?: string; pinned?: boolean }) => (c.priority === "urgent" ? 2 : c.pinned ? 1 : 0);
  cards.sort((a, b) => rank(b) - rank(a));
  // Tệp phát qua /api/media (lưu đệm lâu dài, tua được video) thay vì đường dẫn tĩnh /uploads/...
  const mapped = cards.map((c) => ({
    ...c,
    imageUrl: c.imageUrl ? mediaUrl(c.imageUrl) : c.imageUrl,
    attachments: (c.attachments || []).map((a: { url: string }) => ({ ...a, url: mediaUrl(a.url) })),
  }));
  return Response.json({ categories, cards: mapped }, { headers: { "Cache-Control": "no-store" } });
}