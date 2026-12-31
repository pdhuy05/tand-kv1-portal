import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { buildFilter } from "@/lib/hearingQuery";
import Hearing from "@/models/Hearing";
import { rateLimit, tooMany } from "@/lib/rateLimit";
import { clientIp } from "@/lib/clientIp";

export const dynamic = "force-dynamic";

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const MAX_DAYS = 62;
const dayNum = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86400_000;

// GET /api/hearings/days?from=2026-10-28&to=2026-11-10&q=&type=&room=&judge=&status=&online=1
// Trả số phiên tòa theo từng ngày trong khoảng [from, to] (tối đa 62 ngày) để vẽ thanh chọn ngày ở trang chủ.
// Áp dụng cùng bộ lọc với danh sách (trừ ngày), nên số trên mỗi ô ngày khớp với kết quả khi bấm vào.
export async function GET(req: NextRequest) {
  await connectDB();
  const rl = await rateLimit(`hearings-days:${clientIp(req)}`, 60, 60_000);
  if (!rl.ok) return tooMany(rl.retryAfter, "Bạn tra cứu quá nhanh. Vui lòng đợi giây lát rồi thử lại.");

  const sp = req.nextUrl.searchParams;
  const from = sp.get("from") || "";
  const to = sp.get("to") || "";
  if (!YMD.test(from) || !YMD.test(to) || dayNum(to) < dayNum(from) || dayNum(to) - dayNum(from) >= MAX_DAYS) {
    return Response.json({ error: `Cần from và to dạng YYYY-MM-DD, cách nhau tối đa ${MAX_DAYS} ngày.` }, { status: 400 });
  }

  const filter = buildFilter(sp, false); // đã có điều kiện from/to theo dateKey
  const rows = await Hearing.aggregate([{ $match: filter }, { $group: { _id: "$dateKey", n: { $sum: 1 } } }]);
  const days: Record<string, number> = {};
  for (const r of rows as { _id: string; n: number }[]) days[r._id] = r.n;
  return Response.json({ days }, { headers: { "Cache-Control": "private, max-age=15" } });
}