import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { isAdmin } from "@/lib/auth";
import { buildFilter, toOutput } from "@/lib/hearingQuery";
import Hearing from "@/models/Hearing";
import { rateLimit, tooMany } from "@/lib/rateLimit";
import { clientIp } from "@/lib/clientIp";

export const dynamic = "force-dynamic";

// GET /api/hearings?q=&from=2026-09-01&to=2026-09-30&room=&type=DS&judge=&clerk=&status=&page=1&limit=20&sort=asc
export async function GET(req: NextRequest) {
  await connectDB();
  const sp = req.nextUrl.searchParams;
  const admin = await isAdmin(req);
  // Tra cứu công khai chạy tìm kiếm chữ trên cả bảng nên giới hạn theo IP; quản trị không bị giới hạn.
  if (!admin) {
    const rl = await rateLimit(`hearings:${clientIp(req)}`, 60, 60_000);
    if (!rl.ok) return tooMany(rl.retryAfter, "Bạn tra cứu quá nhanh. Vui lòng đợi giây lát rồi thử lại.");
  }
  const page = Math.max(1, parseInt(sp.get("page") || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(sp.get("limit") || "20", 10) || 20));
  const dir = sp.get("sort") === "desc" ? -1 : 1;
  const filter = buildFilter(sp, admin);

  const [items, total] = await Promise.all([
    Hearing.find(filter)
      .sort({ dateKey: dir, time: dir, roomLabel: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Hearing.countDocuments(filter),
  ]);

  return Response.json({
    items: items.map((d: object) => toOutput(d, admin)),
    total,
    page,
    limit,
    pages: Math.ceil(total / limit) || 1,
  });
}