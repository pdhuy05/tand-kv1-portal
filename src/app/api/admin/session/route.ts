import { audit } from "@/lib/audit";
import { clientIp } from "@/lib/clientIp";
import { adminExists, csrfBlocked, unauthorized } from "@/lib/auth";
import { readSession, destroySession, destroyAllFor, buildClearCookie, isHttps } from "@/lib/adminSession";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// GET /api/admin/session  → trình duyệt hỏi "tôi còn đăng nhập không?". 200 {ok,name,expiresAt} hoặc 401.
export async function GET(req: Request) {
  try {
    const s = await readSession(req);
    if (!s || !adminExists(s.name)) return unauthorized();
    return Response.json({ ok: true, name: s.name, expiresAt: s.expiresAt }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Cơ sở dữ liệu tạm thời không phản hồi." }, { status: 503 });
  }
}

// DELETE /api/admin/session          → đăng xuất thiết bị này
// DELETE /api/admin/session?all=1    → đăng xuất MỌI thiết bị của bạn (dùng khi nghi lộ mật khẩu/mất máy)
// Luôn xóa cookie ở trình duyệt, kể cả khi phiên đã hết hạn (đăng xuất lặp lại không lỗi).
export async function DELETE(req: Request) {
  const clear = { "Set-Cookie": buildClearCookie(isHttps(req)), "Cache-Control": "no-store" };
  if (csrfBlocked(req)) return Response.json({ error: "Yêu cầu bị từ chối (nguồn gửi không hợp lệ)." }, { status: 403, headers: clear });
  try {
    const s = await readSession(req);
    const all = new URL(req.url).searchParams.get("all") === "1";
    if (s) {
      const ip = clientIp(req);
      if (all) {
        const n = await destroyAllFor(s.name);
        audit({ admin: s.name, ip, action: "ĐĂNG XUẤT MỌI THIẾT BỊ", detail: `Đã đóng ${n} phiên` });
      } else {
        await destroySession(req);
        audit({ admin: s.name, ip, action: "ĐĂNG XUẤT" });
      }
    } else {
      await destroySession(req);
    }
  } catch {
    /* vẫn xóa cookie phía trình duyệt */
  }
  return Response.json({ ok: true }, { headers: clear });
}