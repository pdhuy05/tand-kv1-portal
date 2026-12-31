import { authorize } from "@/lib/auth";
import { applyAction, rejectAction, undoAction } from "@/lib/ai/tools";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

/**
 * POST /api/admin/ai/apply  Body: { id, op: "apply" | "reject" | "undo", confirmDanger?: boolean }
 * Đây là NƠI DUY NHẤT thật sự thay đổi dữ liệu theo đề xuất của AI, và chỉ chạy khi người quản trị bấm nút.
 * Mọi thay đổi đi qua các API quản trị có sẵn (kiểm tra mật khẩu, khóa IP, nhật ký, kiểm tra dữ liệu).
 */
export async function POST(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  const body = await req.json().catch(() => null);
  const id = String(body?.id || "");
  const ctx = { cookie: req.headers.get("cookie") || "", adminName: who.name, ip: who.ip, forwardedFor: req.headers.get("x-forwarded-for") || "" };

  const r = body?.op === "reject" ? await rejectAction(id, ctx) : body?.op === "undo" ? await undoAction(id, ctx) : await applyAction(id, ctx, body?.confirmDanger === true);
  return Response.json(r, { status: r.ok ? 200 : 422 });
}