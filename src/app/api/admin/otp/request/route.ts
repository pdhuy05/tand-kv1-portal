import { NextRequest } from "next/server";
import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { authorizePassword } from "@/lib/auth";
import { audit } from "@/lib/audit";
import AdminOtp from "@/models/AdminOtp";
import { createSession, buildSetCookie, isHttps } from "@/lib/adminSession";
import { emailOf, maskEmail, genOtpCode, hashOtpCode, otpExpiry, sendOtpMail } from "@/lib/adminOtp";

// POST /api/admin/otp/request
// Header: x-admin-key: <mật khẩu quản trị>
// Bước 1 của đăng nhập 2 lớp: kiểm tra ĐÚNG mật khẩu (dùng chung cơ chế khóa IP của authorizePassword(),
// nên thử sai ở đây cũng bị tính vào cùng bộ đếm với /api/admin/ping — không có cách nào "né" khóa
// bằng việc gọi route khác). Nếu đúng, sinh mã 6 số, gửi tới email đã đăng ký của quản trị viên đó.
export async function POST(req: NextRequest) {
  const who = await authorizePassword(req);
  if (!who.ok) return who.res;

  // Tắt bước mã email bằng .env: ADMIN_OTP_DISABLED=true → đúng mật khẩu là cấp phiên ngay.
  // Bỏ biến này (và khởi động lại máy chủ) để bật lại xác thực 2 lớp.
  if (process.env.ADMIN_OTP_DISABLED === "true") {
    try {
      const sess = await createSession(who.name, req, who.ip);
      audit({ admin: who.name, ip: who.ip, action: "ĐĂNG NHẬP KHÔNG OTP", detail: "OTP đang tắt trong cấu hình" });
      return Response.json(
        { ok: true, skipOtp: true },
        { headers: { "Set-Cookie": buildSetCookie(sess.token, sess.maxAgeS, isHttps(req)), "Cache-Control": "no-store" } },
      );
    } catch {
      return Response.json({ error: "Không tạo được phiên đăng nhập. Vui lòng thử lại." }, { status: 503 });
    }
  }

  const to = emailOf(who.name);
  if (!to) {
    return Response.json(
      {
        error: `Tài khoản "${who.name}" chưa được gán email nhận mã OTP. Thêm vào .env: ADMIN_EMAILS=${who.name}:email@cua-ban.vn rồi khởi động lại máy chủ.`,
      },
      { status: 400 },
    );
  }

  const loginId = crypto.randomUUID();
  const code = genOtpCode();

  try {
    await connectDB();
    await AdminOtp.create({
      loginId,
      name: who.name,
      ip: who.ip,
      codeHash: hashOtpCode(code),
      attempts: 0,
      expiresAt: otpExpiry(),
    });
    await sendOtpMail({ to, name: who.name, code, ip: who.ip });
  } catch (e) {
    audit({ admin: who.name, ip: who.ip, action: "GỬI OTP THẤT BẠI", detail: (e as Error).message.slice(0, 200) });
    return Response.json({ error: "Không gửi được email chứa mã xác thực. Vui lòng thử lại sau hoặc liên hệ người quản trị." }, { status: 503 });
  }

  audit({ admin: who.name, ip: who.ip, action: "YÊU CẦU MÃ OTP", detail: `Gửi tới ${maskEmail(to)}` });
  return Response.json({ ok: true, loginId, emailMasked: maskEmail(to) });
}