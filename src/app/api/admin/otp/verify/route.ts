import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { clientIp } from "@/lib/clientIp";
import { rateLimit, tooMany } from "@/lib/rateLimit";
import { audit } from "@/lib/audit";
import { adminExists } from "@/lib/auth";
import { createSession, buildSetCookie, isHttps } from "@/lib/adminSession";
import AdminOtp from "@/models/AdminOtp";
import { otpMatches, OTP_MAX_ATTEMPTS_EXPORT as MAX_ATTEMPTS } from "@/lib/adminOtp";

// POST /api/admin/otp/verify   body: { loginId, code }
// Bước 2 của đăng nhập: kiểm tra mã 6 số gửi qua email, khớp với loginId do bước 1 trả về.
// ĐÚNG mã thì máy chủ mới cấp PHIÊN đăng nhập (cookie HttpOnly, SameSite=Strict). Đây là nơi duy nhất cấp quyền quản trị:
// không có cách nào có phiên mà bỏ qua OTP.
// Giới hạn theo IP (chặn dò hàng loạt) CỘNG giới hạn theo từng mã (tối đa 5 lần sai rồi hủy mã,
// phải xin mã mới) — hai lớp này độc lập nhau, mỗi lớp chặn một kiểu lạm dụng khác nhau.
export async function POST(req: NextRequest) {
  const ip = clientIp(req);

  // Lớp 1: chặn việc dò ồ ạt nhiều loginId/mã khác nhau từ cùng một IP.
  const rl = await rateLimit(`otpverify:${ip}`, 30, 10 * 60_000);
  if (!rl.ok) return tooMany(rl.retryAfter, "Bạn thử quá nhiều lần. Vui lòng đợi rồi thử lại.");

  let body: { loginId?: string; code?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Dữ liệu gửi lên không hợp lệ." }, { status: 400 });
  }
  const loginId = String(body.loginId || "").trim();
  const code = String(body.code || "").trim();
  if (!loginId || !/^\d{6}$/.test(code)) {
    return Response.json({ error: "Thiếu mã đăng nhập hoặc mã OTP không đúng định dạng 6 số." }, { status: 400 });
  }

  await connectDB();
  const rec = await AdminOtp.findOne({ loginId });
  if (!rec || rec.expiresAt.getTime() < Date.now()) {
    if (rec) await AdminOtp.deleteOne({ _id: rec._id }).catch(() => {});
    return Response.json({ error: "Mã đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại từ đầu." }, { status: 400 });
  }

  // Lớp 2: tối đa 5 lần sai cho CHÍNH mã này, không liên quan tới khóa IP của bước nhập mật khẩu.
  if (otpMatches(code, rec.codeHash)) {
    await AdminOtp.deleteOne({ _id: rec._id }).catch(() => {});
    if (!adminExists(rec.name)) return Response.json({ error: "Tài khoản này không còn quyền quản trị." }, { status: 403 });
    try {
      const sess = await createSession(rec.name, req, ip);
      audit({ admin: rec.name, ip, action: "XÁC THỰC OTP THÀNH CÔNG", detail: "Đã cấp phiên đăng nhập" });
      return Response.json({ ok: true, name: rec.name }, { headers: { "Set-Cookie": buildSetCookie(sess.token, sess.maxAgeS, isHttps(req)), "Cache-Control": "no-store" } });
    } catch {
      return Response.json({ error: "Không tạo được phiên đăng nhập. Vui lòng thử lại." }, { status: 503 });
    }
  }

  rec.attempts += 1;
  if (rec.attempts >= MAX_ATTEMPTS) {
    await AdminOtp.deleteOne({ _id: rec._id }).catch(() => {});
    audit({ admin: rec.name, ip, action: "KHÓA OTP", detail: `Sai mã ${rec.attempts} lần liên tiếp` });
    return Response.json({ error: "Nhập sai mã quá nhiều lần. Mã đã bị hủy — vui lòng yêu cầu mã mới." }, { status: 429 });
  }
  await rec.save();
  const left = MAX_ATTEMPTS - rec.attempts;
  return Response.json({ error: `Mã OTP không đúng. Còn ${left} lần thử.`, attemptsLeft: left }, { status: 401 });
}