import { connectDB } from "@/lib/db";
import Section from "@/models/Section";
import { getHiddenNavKeys } from "@/lib/navSettings";

export const dynamic = "force-dynamic";

// Danh mục nội dung đang bật + khóa các mục cố định đang bị ẩn, dùng cho menu công khai và trang /danh-muc/[key]
export async function GET() {
  await connectDB();
  const [items, hidden] = await Promise.all([
    Section.find({ active: true }).sort({ order: 1, label: 1 }).select("key label kind description").lean(),
    getHiddenNavKeys().catch(() => [] as string[]),
  ]);
  return Response.json({ items, hidden });
}