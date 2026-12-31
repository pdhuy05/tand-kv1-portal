import { authorizePassword } from "@/lib/auth";

export const dynamic = "force-dynamic";

// BƯỚC 1 của đăng nhập: kiểm tra mật khẩu (header x-admin-key), có khóa IP đoán mật khẩu. KHÔNG cấp quyền gì:
// mật khẩu đúng vẫn phải qua mã OTP thì máy chủ mới cấp phiên. Để kiểm tra đã đăng nhập chưa, dùng GET /api/admin/session.
export async function GET(req: Request) {
  const who = await authorizePassword(req);
  if (!who.ok) return who.res;
  return Response.json({ ok: true, name: who.name });
}