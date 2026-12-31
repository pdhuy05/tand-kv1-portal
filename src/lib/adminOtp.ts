import crypto from "crypto";
import { site } from "@/config/site";
import { getMailConfig, makeTransport } from "@/lib/mail";

/* ============================================================
 *  Bước xác thực email (OTP) cho đăng nhập quản trị.
 *  Máy chủ email khai báo trong .env (SMTP_HOST, SMTP_USER, SMTP_PASS...), gửi tới hộp thư RIÊNG của từng quản trị viên, khai báo trong .env:
 *
 *    ADMIN_EMAILS=admin:admin@toaan.gov.vn,an:an@toaan.gov.vn
 *
 *  Tên đứng trước dấu hai chấm phải KHỚP với tên trong ADMIN_KEY ("admin")
 *  hoặc trong ADMIN_KEYS (vd "an" nếu có ADMIN_KEYS=an:matkhau...).
 *  Quản trị viên nào không có trong danh sách này sẽ không đăng nhập được
 *  (xem thông báo lỗi cụ thể ở route /api/admin/otp/request).
 * ============================================================ */

const OTP_TTL_MS = 5 * 60_000; // mã có hiệu lực 5 phút
const OTP_MAX_ATTEMPTS = 5; // nhập sai quá số này thì mã bị hủy, phải xin mã mới

/** Đọc ADMIN_EMAILS từ .env, trả về email ứng với tên quản trị viên (rỗng nếu chưa khai báo). */
export function emailOf(name: string): string {
  for (const part of (process.env.ADMIN_EMAILS || "").split(/[,;\n]+/)) {
    const i = part.indexOf(":");
    if (i <= 0) continue;
    const n = part.slice(0, i).trim();
    const email = part.slice(i + 1).trim();
    if (n === name && email) return email;
  }
  return "";
}

/** Che bớt email khi hiển thị cho người dùng, vd "an@gmail.com" → "a*@gmail.com". */
export function maskEmail(email: string): string {
  const [user, domain] = email.split("@");
  if (!user || !domain) return email;
  const shown = user.slice(0, 1);
  return `${shown}${"*".repeat(Math.max(1, user.length - 1))}@${domain}`;
}

/** Sinh mã OTP 6 số ngẫu nhiên an toàn (không dùng Math.random). */
export function genOtpCode(): string {
  return String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
}

export function hashOtpCode(code: string): string {
  return crypto.createHash("sha256").update(code).digest("hex");
}

/** So sánh hằng thời gian, giống cách so sánh mật khẩu chính trong auth.ts. */
export function otpMatches(code: string, codeHash: string): boolean {
  const a = Buffer.from(hashOtpCode(code), "hex");
  const b = Buffer.from(codeHash, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function otpExpiry(): Date {
  return new Date(Date.now() + OTP_TTL_MS);
}

export const OTP_MAX_ATTEMPTS_EXPORT = OTP_MAX_ATTEMPTS;

/** Cấu hình email đã đủ để GỬI hay chưa. */
function mailSendable(cfg: { host: string; user: string; pass: string }) {
  return !!(cfg.host && cfg.user && cfg.pass);
}

const esc = (s: unknown) =>
  String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/** Gửi mã OTP tới email của quản trị viên. Ném lỗi nếu chưa cấu hình SMTP hoặc gửi thất bại. */
export async function sendOtpMail(opts: { to: string; name: string; code: string; ip: string }) {
  const cfg = getMailConfig();
  if (!mailSendable(cfg)) {
    throw new Error(
      "Chưa cấu hình máy chủ email (SMTP). Đặt SMTP_HOST/SMTP_USER/SMTP_PASS trong .env.",
    );
  }
  const t = makeTransport(cfg);
  const when = new Date().toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false });
  const html = `<!doctype html><html lang="vi"><body style="margin:0;background:#eeeeea;padding:24px 12px;font-family:Georgia,'Times New Roman',serif;color:#111">
<div style="max-width:480px;margin:0 auto;background:#f9f9f7;border:2px solid #111">
  <div style="border-bottom:3px double #111;padding:16px 24px;text-align:center">
    <div style="font:11px/1.4 Courier New,monospace;letter-spacing:.2em;text-transform:uppercase;color:#525252">${esc(site.portalName)}</div>
    <div style="font-size:16px;font-weight:700;margin-top:4px">${esc(site.courtName)}</div>
  </div>
  <div style="padding:24px;text-align:center">
    <div style="font:11px Courier New,monospace;letter-spacing:.2em;text-transform:uppercase;color:#cc0000">Mã xác thực đăng nhập quản trị</div>
    <div style="border:2px solid #111;padding:14px;margin-top:14px;background:#fff">
      <div style="font:700 32px Courier New,monospace;letter-spacing:.3em">${esc(opts.code)}</div>
    </div>
    <p style="margin:16px 0 0;font-size:13px;color:#525252">Mã có hiệu lực trong 5 phút. Không chia sẻ mã này cho bất kỳ ai, kể cả người tự xưng là quản trị viên khác.</p>
    <p style="margin:12px 0 0;font-size:12px;color:#8a8a8a">Yêu cầu từ IP ${esc(opts.ip)} lúc ${esc(when)}. Nếu không phải bạn, hãy đổi mật khẩu quản trị ngay.</p>
  </div>
</div></body></html>`;
  await t.sendMail({
    from: cfg.from,
    to: opts.to,
    subject: `Mã xác thực đăng nhập quản trị: ${opts.code}`,
    html,
    text: `Mã xác thực đăng nhập quản trị của bạn là: ${opts.code} (hết hạn sau 5 phút). Yêu cầu từ IP ${opts.ip} lúc ${when}.`,
  });
}