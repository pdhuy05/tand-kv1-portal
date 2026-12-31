import { connectDB } from "@/lib/db";
import { ensureDefaultTicker } from "@/lib/ticker";
import TickerItem from "@/models/TickerItem";

export const dynamic = "force-dynamic";

type Row = { _id: unknown; text: string; href: string };

// Công khai: chỉ trả các mục đang bật, đúng thứ tự
export async function GET() {
  await connectDB();
  await ensureDefaultTicker();
  const rows = await TickerItem.find({ active: true }).sort({ order: 1, createdAt: 1 }).lean<Row[]>();
  return Response.json({ items: rows.map((r) => ({ id: String(r._id), text: r.text, href: r.href || "" })) });
}