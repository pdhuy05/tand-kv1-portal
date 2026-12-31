import mongoose from "mongoose";
import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import AiConversation from "@/models/AiConversation";
import AiAction from "@/models/AiAction";
import { toDTO } from "@/lib/ai/tools";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET /api/admin/ai/conversations            → danh sách cuộc trò chuyện của chính bạn
// GET /api/admin/ai/conversations?id=...     → một cuộc trò chuyện (kèm các đề xuất)
export async function GET(req: NextRequest) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const id = req.nextUrl.searchParams.get("id");
  if (id) {
    if (!mongoose.isValidObjectId(id)) return Response.json({ error: "id không hợp lệ" }, { status: 400 });
    const c: any = await AiConversation.findOne({ _id: id, owner: who.name }).lean();
    if (!c) return Response.json({ error: "Không tìm thấy cuộc trò chuyện." }, { status: 404 });
    const ids = c.messages.flatMap((m: any) => m.actionIds || []);
    const actions = ids.length ? await AiAction.find({ _id: { $in: ids } }).lean() : [];
    const map = new Map(actions.map((a: any) => [String(a._id), toDTO(a)]));
    return Response.json({
      id: String(c._id),
      title: c.title,
      messages: c.messages.map((m: any) => ({ role: m.role, text: m.text, files: m.files || [], actions: (m.actionIds || []).map((x: any) => map.get(String(x))).filter(Boolean) })),
    });
  }
  const items: any[] = await AiConversation.find({ owner: who.name }).sort({ updatedAt: -1 }).limit(30).select("title updatedAt").lean();
  return Response.json({ items: items.map((c) => ({ id: String(c._id), title: c.title, updatedAt: c.updatedAt })) });
}

// DELETE { id } — xóa một cuộc trò chuyện của bạn (không xóa nhật ký quản trị)
export async function DELETE(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  const body = await req.json().catch(() => null);
  if (!mongoose.isValidObjectId(body?.id)) return Response.json({ error: "id không hợp lệ" }, { status: 400 });
  await connectDB();
  await AiConversation.deleteOne({ _id: body.id, owner: who.name });
  return Response.json({ ok: true });
}