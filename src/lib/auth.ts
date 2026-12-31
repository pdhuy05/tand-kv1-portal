import crypto from "crypto";
import { connectDB } from "@/lib/db";
import { clientIp } from "@/lib/clientIp";
import { audit } from "@/lib/audit";
import { readSession } from "@/lib/adminSession";
import RateLimit from "@/models/RateLimit";

/**
 * Quản trị có HAI lớp, và máy chủ ép cả hai (không chỉ giao diện):
 *   1) Đăng nhập: mật khẩu (authorizePassword) + mã OTP email (/api/admin/otp/verify) → máy chủ cấp phiên (cookie HttpOnly).
 *   2) Mọi API quản trị: authorize() chỉ chấp nhận phiên hợp lệ. Biết mật khẩu mà chưa qua OTP thì KHÔNG gọi được API nào.
 *
 * Mật khẩu cấu hình trong .env:
 *   ADMIN_KEY=...                         một mật khẩu chung (tên hiện trong nhật ký là "admin")
 *   ADMIN_KEYS=an:matkhau1,binh:matkhau2  mỗi người một mật khẩu riêng: nhật ký ghi rõ ai làm gì,
 *                                         thu hồi một người chỉ cần xóa mật khẩu của người đó (phiên của họ cũng mất hiệu lực ngay).
 * Hai biến dùng được cùng lúc.
 */
type Admin = { name: string; hash: Buffer };
const sha = (s: string) => crypto.createHash("sha256").update(s).digest();

function admins(): Admin[] {
  const out: Admin[] = [];
  const main = process.env.ADMIN_KEY;
  if (main) out.push({ name: "admin", hash: sha(main) });
  for (const part of (process.env.ADMIN_KEYS || "").split(/[,;\n]+/)) {
    const i = part.indexOf(":");
    if (i <= 0) continue;
    const name = part.slice(0, i).trim().slice(0, 40);
    const key = part.slice(i + 1).trim();
    if (name && key) out.push({ name, hash: sha(key) });
  }
  return out;
}

/** Người này còn trong danh sách quản trị của .env không? (xóa khỏi .env = mọi phiên của họ chết ngay) */
export function adminExists(name: string): boolean {
  return admins().some((a) => a.name === name);
}

/** Tên người quản trị nếu mật khẩu đúng, ngược lại null. So sánh hằng thời gian với TẤT CẢ mật khẩu (không dừng sớm). */
function match(sent: string): string | null {
  const h = sha(sent);
  let found: string | null = null;
  for (const a of admins()) if (crypto.timingSafeEqual(a.hash, h) && !found) found = a.name;
  return found;
}

/** Quản trị đã đăng nhập (phiên hợp lệ) hay chưa. Không ghi nhật ký. Dùng cho trang công khai có thêm dữ liệu cho quản trị. */
export async function isAdmin(req: Request): Promise<boolean> {
  try {
    const s = await readSession(req);
    return !!s && adminExists(s.name);
  } catch {
    return false;
  }
}

export function unauthorized() {
  return Response.json({ error: "Cần đăng nhập quản trị (chưa đăng nhập hoặc phiên đã hết hạn)." }, { status: 401 });
}
function wrongPassword() {
  return Response.json({ error: "Cần quyền quản trị (sai hoặc thiếu mật khẩu)." }, { status: 401 });
}

/**
 * Chống CSRF cho thao tác thay đổi dữ liệu bằng cookie: (1) bắt buộc có header x-admin-key (trang web khác không thể gửi header tùy biến
 * tới server này nếu không được CORS cho phép, mà server không bật CORS); (2) nếu có header Origin thì tên miền phải trùng chính server này.
 * Đứng sau proxy mà tên miền hiển thị khác tên miền nội bộ: liệt kê thêm vào ADMIN_ALLOWED_ORIGINS=https://a.vn,https://b.vn
 */
export function csrfBlocked(req: Request): boolean {
  const m = req.method;
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") return false;
  if (!req.headers.get("x-admin-key")) return true;
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    const oh = new URL(origin).hostname.toLowerCase();
    const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "").split(",")[0].trim().replace(/:\d+$/, "").toLowerCase();
    if (oh === host) return false;
    const extra = (process.env.ADMIN_ALLOWED_ORIGINS || "").split(/[,;\s]+/).filter(Boolean);
    return !extra.some((o) => {
      try {
        return new URL(o).hostname.toLowerCase() === oh;
      } catch {
        return false;
      }
    });
  } catch {
    return true;
  }
}

/* ---------- Khóa theo IP khi thử sai mật khẩu ---------- */
const FREE_TRIES = 5; // sai tới 5 lần thì bắt đầu khóa
const BASE_LOCK_S = 15; // lần khóa đầu 15 giây, mỗi lần sai thêm gấp đôi: 15s, 30s, 1p, 2p, 4p … tối đa 1 giờ
const MAX_LOCK_S = 3600;
const MEMORY_MS = 2 * 3600_000; // im lặng 2 giờ thì quên

export type AuthResult = { ok: true; name: string; ip: string } | { ok: false; res: Response };

/**
 * Cổng vào cho MỌI API quản trị (trừ các route đăng nhập): chỉ chấp nhận phiên đăng nhập hợp lệ (cookie HttpOnly,
 * chỉ được cấp sau khi qua cả mật khẩu và OTP), kiểm tra chống CSRF, ghi nhật ký thao tác thay đổi dữ liệu.
 *   const who = await authorize(req);
 *   if (!who.ok) return who.res;
 */
export async function authorize(req: Request): Promise<AuthResult> {
  let s;
  try {
    s = await readSession(req);
  } catch {
    return { ok: false, res: Response.json({ error: "Cơ sở dữ liệu tạm thời không phản hồi. Vui lòng thử lại sau ít giây." }, { status: 503 }) };
  }
  if (!s || !adminExists(s.name)) return { ok: false, res: unauthorized() };
  if (csrfBlocked(req)) return { ok: false, res: Response.json({ error: "Yêu cầu bị từ chối (nguồn gửi không hợp lệ)." }, { status: 403 }) };
  const ip = clientIp(req);
  if (req.method !== "GET" && req.method !== "HEAD") audit({ admin: s.name, ip, action: `${req.method} ${new URL(req.url).pathname}` });
  return { ok: true, name: s.name, ip };
}

/**
 * CHỈ dành cho các route ở BƯỚC ĐĂNG NHẬP (/api/admin/ping, /api/admin/otp/request): kiểm tra mật khẩu gửi trong header x-admin-key,
 * khóa IP đoán mật khẩu (tăng dần thời gian chờ), ghi nhật ký. Bộ đếm nằm trong MongoDB nên gọi thẳng API cũng bị chặn như nhau.
 * Chỉ lần gửi mật khẩu SAI mới bị tính; thiếu header không bị tính. Mật khẩu đúng KHÔNG đủ để dùng các API quản trị khác.
 */
export async function authorizePassword(req: Request): Promise<AuthResult> {
  const sent = req.headers.get("x-admin-key");
  if (!sent) return { ok: false, res: wrongPassword() };

  const ip = clientIp(req);
  const lockKey = `adm:${ip}`;
  const now = Date.now();
  let usable = true; // MongoDB trục trặc thì không có khóa, nhưng mật khẩu vẫn phải đúng

  try {
    await connectDB();
    const rec = await RateLimit.findOne({ key: lockKey }).lean<{ count: number; lockedUntil: Date | null }>();
    if (rec?.lockedUntil && rec.lockedUntil.getTime() > now) {
      const wait = Math.ceil((rec.lockedUntil.getTime() - now) / 1000);
      return {
        ok: false,
        res: Response.json(
          { error: `Nhập sai mật khẩu quá nhiều lần. Vui lòng thử lại sau ${wait < 90 ? `${wait} giây` : `${Math.ceil(wait / 60)} phút`}.` },
          { status: 429, headers: { "Retry-After": String(wait) } },
        ),
      };
    }
    const name = match(sent);
    if (name) {
      if (rec) RateLimit.deleteOne({ key: lockKey }).catch(() => {}); // mật khẩu đúng thì xóa bộ đếm sai
      if (req.method !== "GET" && req.method !== "HEAD") audit({ admin: name, ip, action: `${req.method} ${new URL(req.url).pathname}` });
      return { ok: true, name, ip };
    }
    // Sai mật khẩu: tăng bộ đếm, từ lần thứ FREE_TRIES trở đi khóa với thời gian gấp đôi mỗi lần
    const doc = await RateLimit.findOneAndUpdate(
      { key: lockKey },
      { $inc: { count: 1 }, $set: { expiresAt: new Date(now + MEMORY_MS) } },
      { upsert: true, new: true },
    ).lean<{ count: number }>();
    const n = doc?.count || 1;
    if (n >= FREE_TRIES) {
      const lockS = Math.min(MAX_LOCK_S, BASE_LOCK_S * 2 ** (n - FREE_TRIES));
      await RateLimit.updateOne({ key: lockKey }, { $set: { lockedUntil: new Date(now + lockS * 1000) } });
      if (n === FREE_TRIES) audit({ admin: "", ip, action: "KHÓA ĐĂNG NHẬP", detail: `Sai mật khẩu ${n} lần liên tiếp` });
    }
    return { ok: false, res: wrongPassword() };
  } catch {
    usable = false;
  }
  if (!usable) {
    const name = match(sent);
    if (name) return { ok: true, name, ip };
  }
  return { ok: false, res: wrongPassword() };
}