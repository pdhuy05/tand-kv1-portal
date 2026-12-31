import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { removeUnusedUploads } from "@/lib/uploadCleanup";
import InfoBoard from "@/models/InfoBoard";
import BulletinCategory from "@/models/BulletinCategory";
import { BOARD_LABELS, DEFAULT_BOARDS, isBoard } from "@/lib/boards";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const docs = await InfoBoard.find().lean<{ key: string; data: unknown }[]>();
  return Response.json({ boards: { ...DEFAULT_BOARDS, ...Object.fromEntries(docs.map((d) => [d.key, d.data])) } });
}

export async function PUT(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  const body = await req.json().catch(() => null);
  const key = String(body?.key || "");
  if (!isBoard(key) || !body?.data || JSON.stringify(body.data).length > 200_000) return Response.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  await connectDB();
  const before = await InfoBoard.findOne({ key }).lean();
  await InfoBoard.updateOne({ key }, { $set: { data: body.data } }, { upsert: true });
  await BulletinCategory.updateOne({ key }, { $setOnInsert: { key, label: BOARD_LABELS[key], order: 90 } }, { upsert: true });
  await removeUnusedUploads(before);
  return Response.json({ ok: true });
}