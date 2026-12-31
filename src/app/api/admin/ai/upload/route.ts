import { NextRequest } from "next/server";
import { authorize } from "@/lib/auth";
import { rateLimit, tooMany } from "@/lib/rateLimit";
import { saveUpload } from "@/lib/ai/files";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/admin/ai/upload — nhận MỘT tệp người dùng gửi cho Trợ lý AI.
 * Thân yêu cầu là chính tệp (application/octet-stream), tên tệp ở header X-File-Name (đã encodeURIComponent).
 * Tệp lưu tạm ở .ai-tmp/ (ngoài thư mục public), tự xóa sau 24 giờ. Trả về { id, name, kind, size }.
 */
export async function POST(req: NextRequest) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  const lim = await rateLimit(`ai-up:${who.name}`, 60, 10 * 60_000);
  if (!lim.ok) return tooMany(lim.retryAfter);

  let name = "";
  try {
    name = decodeURIComponent(req.headers.get("x-file-name") || "");
  } catch {
    name = req.headers.get("x-file-name") || "";
  }
  if (!name || !req.body) return Response.json({ error: "Thiếu tệp để tải lên." }, { status: 400 });
  try {
    const att = await saveUpload(req.body, name, who.name);
    return Response.json({ id: att.id, name: att.name, kind: att.kind, size: att.size }, { status: 201 });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}