import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import Posting from "@/models/Posting";
import { cleanHref } from "@/lib/ticker";

export const dynamic = "force-dynamic";

// GET /api/postings?section=niem-yet&page=1&limit=20
export async function GET(req: NextRequest) {
  await connectDB();
  const sp = req.nextUrl.searchParams;
  const sectionKey = (sp.get("section") || "").trim().toLowerCase();
  if (!sectionKey) return Response.json({ error: "Thiếu tham số danh mục." }, { status: 400 });

  const page = Math.max(1, parseInt(sp.get("page") || "1", 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(sp.get("limit") || "20", 10) || 20));
  const now = new Date();
  const filter = {
    sectionKey,
    active: true,
    $or: [{ expiresAt: null }, { expiresAt: { $gte: now } }],
  };

  const [items, total] = await Promise.all([
    Posting.find(filter)
      .sort({ pinned: -1, publishedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .select("title content fileUrl fileType publishedAt pinned")
      .lean(),
    Posting.countDocuments(filter),
  ]);

  // Bài đăng cũ có thể đã lưu link lạ trước khi có bộ lọc: bỏ link không hợp lệ khi trả ra ngoài.
  const safe = items.map((it) => {
    const l = cleanHref((it as { fileUrl?: string }).fileUrl);
    return { ...it, fileUrl: l.ok ? l.value : "" };
  });
  return Response.json({ items: safe, total, page, limit, pages: Math.ceil(total / limit) || 1 });
}