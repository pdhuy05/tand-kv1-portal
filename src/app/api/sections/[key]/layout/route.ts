import { connectDB } from "@/lib/db";
import Layout from "@/models/Layout";
import Posting from "@/models/Posting";
import { cleanHref } from "@/lib/ticker";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ key: string }> };
type LayoutDoc = {
  cols: number;
  rowHeight: number;
  items: { postingId: unknown; x: number; y: number; w: number; h: number }[];
};

// GET: layout công khai kèm nội dung từng bài (chỉ bài đang hiện, chưa hết hạn).
// blocks rỗng = danh mục này chưa có layout tùy chỉnh -> phía client tự rơi về danh sách mặc định.
export async function GET(_req: Request, { params }: Ctx) {
  await connectDB();
  const { key } = await params;
  const sectionKey = key.toLowerCase();

  const layout = await Layout.findOne({ sectionKey }).lean<LayoutDoc | null>();
  if (!layout || layout.items.length === 0) {
    return Response.json({ cols: 12, rowHeight: 36, blocks: [] });
  }

  const now = new Date();
  const postingIds = layout.items.map((it) => it.postingId);
  const postings = await Posting.find({
    _id: { $in: postingIds },
    active: true,
    $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }],
  })
    .select("title content fileUrl fileType publishedAt pinned")
    .lean();
  const byId = new Map(postings.map((p) => [String(p._id), p]));

  const blocks = layout.items
    .filter((it) => byId.has(String(it.postingId)))
    .map((it) => {
      const p = byId.get(String(it.postingId)) as { fileUrl?: string };
      const l = cleanHref(p.fileUrl); // bỏ link không hợp lệ (javascript:, data:…) từ dữ liệu cũ
      return { x: it.x, y: it.y, w: it.w, h: it.h, posting: { ...p, fileUrl: l.ok ? l.value : "" } };
    });

  return Response.json({ cols: layout.cols, rowHeight: layout.rowHeight, blocks });
}