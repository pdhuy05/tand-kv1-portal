import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { removeUnusedUploads } from "@/lib/uploadCleanup";
import Posting from "@/models/Posting";
import { cleanHref } from "@/lib/ticker";

export const dynamic = "force-dynamic";

// GET /api/admin/postings?section=niem-yet — toàn bộ bài (kể cả đang ẩn/hết hạn) để quản trị
export async function GET(req: NextRequest) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const sectionKey = (req.nextUrl.searchParams.get("section") || "").trim().toLowerCase();
  const filter = sectionKey ? { sectionKey } : {};
  const items = await Posting.find(filter).sort({ pinned: -1, publishedAt: -1 }).lean();
  return Response.json({ items });
}

// POST: tạo bài niêm yết mới. Body: { sectionKey, title, content?, fileUrl?, fileType?, publishedAt?, expiresAt?, pinned? }
export async function POST(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();

  const body = await req.json().catch(() => null);
  const sectionKey = String(body?.sectionKey || "").trim().toLowerCase();
  const title = String(body?.title || "").trim();
  if (!sectionKey || !title) return Response.json({ error: "Cần chọn danh mục và nhập tiêu đề." }, { status: 400 });

  const link = cleanHref(body?.fileUrl); // chỉ nhận đường dẫn trong trang hoặc http(s): chặn javascript:, data:…
  if (!link.ok) return Response.json({ error: link.error }, { status: 400 });

  const item = await Posting.create({
    sectionKey,
    title,
    content: String(body?.content || "").trim(),
    fileUrl: link.value,
    fileType: ["pdf", "image", "doc"].includes(body?.fileType) ? body.fileType : "",
    publishedAt: body?.publishedAt ? new Date(body.publishedAt) : new Date(),
    expiresAt: body?.expiresAt ? new Date(body.expiresAt) : null,
    pinned: !!body?.pinned,
    active: true,
  });

  return Response.json({ item }, { status: 201 });
}

// PATCH: sửa 1 bài. Body: { id, ...changes }
export async function PATCH(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();

  const body = await req.json().catch(() => null);
  if (!body?.id) return Response.json({ error: "Thiếu id bài niêm yết." }, { status: 400 });

  const update: Record<string, unknown> = {};
  if (typeof body.title === "string" && body.title.trim()) update.title = body.title.trim();
  if (typeof body.content === "string") update.content = body.content.trim();
  if (typeof body.fileUrl === "string") {
    const link = cleanHref(body.fileUrl);
    if (!link.ok) return Response.json({ error: link.error }, { status: 400 });
    update.fileUrl = link.value;
  }
  if (typeof body.fileType === "string") update.fileType = ["pdf", "image", "doc"].includes(body.fileType) ? body.fileType : "";
  if (typeof body.pinned === "boolean") update.pinned = body.pinned;
  if (typeof body.active === "boolean") update.active = body.active;
  if (body.publishedAt) update.publishedAt = new Date(body.publishedAt);
  if ("expiresAt" in body) update.expiresAt = body.expiresAt ? new Date(body.expiresAt) : null;

  const before = await Posting.findById(body.id).lean();
  const item = await Posting.findByIdAndUpdate(body.id, update, { new: true });
  if (!item) return Response.json({ error: "Không tìm thấy bài niêm yết." }, { status: 404 });
  await removeUnusedUploads(before); 
  return Response.json({ item });
}

// DELETE: Body: { id }
export async function DELETE(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();

  const body = await req.json().catch(() => null);
  if (!body?.id) return Response.json({ error: "Thiếu id bài niêm yết." }, { status: 400 });

  const item = await Posting.findByIdAndDelete(body.id);
  if (!item) return Response.json({ error: "Không tìm thấy bài niêm yết." }, { status: 404 });
  await removeUnusedUploads(item);
  return Response.json({ ok: true });
}