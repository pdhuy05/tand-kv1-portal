import crypto from "crypto";
import { connectDB } from "@/lib/db";
import AdminSession from "@/models/AdminSession";

/**
 * Phiên đăng nhập quản trị bằng cookie HttpOnly.
 *   ADMIN_SESSION_HOURS   hạn tuyệt đối của phiên (mặc định 12 giờ)
 *   ADMIN_IDLE_MINUTES    không thao tác quá số phút này thì phiên hết hạn (mặc định 120)
 * Mỗi người tối đa 5 phiên cùng lúc (đăng nhập thêm thì phiên cũ nhất bị đóng).
 */
export const SESSION_COOKIE = "tand_admin_session";
const MAX_PER_USER = 5;
const TOKEN_RE = /^tsess_[A-Za-z0-9_-]{43}$/;

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : d;
};
const absMs = () => num(process.env.ADMIN_SESSION_HOURS, 12) * 3600_000;
const idleMs = () => num(process.env.ADMIN_IDLE_MINUTES, 120) * 60_000;
const hashToken = (t: string) => crypto.createHash("sha256").update(t).digest("hex");

export function isHttps(req: Request): boolean {
  const xfp = (req.headers.get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
  if (xfp) return xfp === "https";
  try {
    return new URL(req.url).protocol === "https:";
  } catch {
    return false;
  }
}

function cookieValue(req: Request, name: string): string {
  const raw = req.headers.get("cookie") || "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}

/** Chuỗi Set-Cookie. HttpOnly (JavaScript không đọc được), SameSite=Strict (không gửi kèm khi bấm từ trang web khác). Secure khi dùng HTTPS. */
export function buildSetCookie(token: string, maxAgeS: number, secure: boolean): string {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeS}${secure ? "; Secure" : ""}`;
}
export function buildClearCookie(secure: boolean): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure ? "; Secure" : ""}`;
}

export async function createSession(name: string, req: Request, ip: string): Promise<{ token: string; maxAgeS: number; expiresAt: Date }> {
  await connectDB();
  const token = `tsess_${crypto.randomBytes(32).toString("base64url")}`;
  const expiresAt = new Date(Date.now() + absMs());
  await AdminSession.create({ tokenHash: hashToken(token), name, ip: ip.slice(0, 80), ua: (req.headers.get("user-agent") || "").slice(0, 200), expiresAt });
  // giữ tối đa MAX_PER_USER phiên: đóng bớt phiên cũ nhất
  const mine: { _id: unknown }[] = await AdminSession.find({ name }).sort({ createdAt: -1 }).select("_id").lean();
  if (mine.length > MAX_PER_USER) await AdminSession.deleteMany({ _id: { $in: mine.slice(MAX_PER_USER).map((x) => x._id) } });
  return { token, maxAgeS: Math.floor(absMs() / 1000), expiresAt };
}

export type Sess = { id: string; name: string; expiresAt: Date };

/** Đọc phiên từ cookie. null = chưa đăng nhập / token sai / hết hạn / quá thời gian không thao tác. Ném lỗi nếu cơ sở dữ liệu trục trặc. */
export async function readSession(req: Request): Promise<Sess | null> {
  const token = cookieValue(req, SESSION_COOKIE);
  if (!TOKEN_RE.test(token)) return null;
  await connectDB();
  const doc: { _id: unknown; name: string; lastSeen: Date; expiresAt: Date } | null = await AdminSession.findOne({ tokenHash: hashToken(token) }).lean();
  if (!doc) return null;
  const now = Date.now();
  if (doc.expiresAt.getTime() <= now || now - new Date(doc.lastSeen).getTime() > idleMs()) {
    await AdminSession.deleteOne({ _id: doc._id }).catch(() => {});
    return null;
  }
  if (now - new Date(doc.lastSeen).getTime() > 60_000) AdminSession.updateOne({ _id: doc._id }, { $set: { lastSeen: new Date(now) } }).catch(() => {});
  return { id: String(doc._id), name: doc.name, expiresAt: doc.expiresAt };
}

export async function destroySession(req: Request): Promise<void> {
  const token = cookieValue(req, SESSION_COOKIE);
  if (!TOKEN_RE.test(token)) return;
  await connectDB();
  await AdminSession.deleteOne({ tokenHash: hashToken(token) });
}

/** Đăng xuất mọi thiết bị của một người. Trả về số phiên đã đóng. */
export async function destroyAllFor(name: string): Promise<number> {
  await connectDB();
  const r = await AdminSession.deleteMany({ name });
  return r.deletedCount || 0;
}