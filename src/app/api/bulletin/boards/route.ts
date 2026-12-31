import { connectDB } from "@/lib/db";
import InfoBoard from "@/models/InfoBoard";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  await connectDB();
  const key = new URL(req.url).searchParams.get("key") || "";
  const doc = await InfoBoard.findOne({ key: String(key) }).lean<{ data: unknown }>();
  return Response.json({ data: doc?.data || null }, { headers: { "Cache-Control": "no-store" } });
}