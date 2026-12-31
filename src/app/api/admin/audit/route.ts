import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import AuditLog from "@/models/AuditLog";

export const dynamic = "force-dynamic";

const DAY = 86400_000;
const startOfTodayVN = () => Math.floor((Date.now() + 7 * 3600_000) / DAY) * DAY - 7 * 3600_000; // 00:00 hôm nay giờ Việt Nam
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// GET /api/admin/audit?page=1&admin=an&type=POST|PATCH|PUT|DELETE|LOCK&days=1|7|30&q=từ khóa
// Nhật ký thao tác quản trị (mới nhất trước), kèm số liệu: thao tác hôm nay, số lần bị khóa trong 7 ngày.
export async function GET(req: NextRequest) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  // Dọn bản ghi rác (không có "action") do file models/RateLimit.js bị dán nhầm nội dung AuditLog: bộ đếm giới hạn đã ghi nhầm vào bảng nhật ký.
  await AuditLog.collection.deleteMany({ action: { $exists: false } }).catch(() => {});
  const sp = req.nextUrl.searchParams;
  const page = Math.max(1, parseInt(sp.get("page") || "1", 10) || 1);
  const limit = 50;
  const admin = (sp.get("admin") || "").trim().slice(0, 40);
  const type = sp.get("type") || "";
  const days = parseInt(sp.get("days") || "0", 10) || 0;
  const q = (sp.get("q") || "").trim().slice(0, 80);

  const filter: Record<string, unknown> = { action: { $exists: true } };
  if (admin) filter.admin = admin;
  if (["POST", "PATCH", "PUT", "DELETE"].includes(type)) filter.action = { $regex: `^${type} ` };
  else if (type === "LOCK") filter.action = { $regex: "^KHÓA" };
  if (days > 0 && days <= 366) filter.at = { $gte: new Date(startOfTodayVN() - (days - 1) * DAY) };
  if (q) {
    const re = new RegExp(escRe(q), "i");
    filter.$and = [{ $or: [{ action: re }, { detail: re }, { ip: re }, { admin: re }] }];
  }

  const [items, total, admins, today, locks] = await Promise.all([
    AuditLog.find(filter).sort({ at: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    AuditLog.countDocuments(filter),
    AuditLog.distinct("admin"),
    AuditLog.countDocuments({ action: { $exists: true }, at: { $gte: new Date(startOfTodayVN()) } }),
    AuditLog.countDocuments({ action: { $regex: "^KHÓA" }, at: { $gte: new Date(startOfTodayVN() - 6 * DAY) } }),
  ]);
  return Response.json({ items, total, page, pages: Math.ceil(total / limit) || 1, admins: admins.filter(Boolean), stat: { today, locksWeek: locks } });
}