import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { removeUnusedUploads } from "@/lib/uploadCleanup";
import { cleanHref, ensureDefaultTicker } from "@/lib/ticker";
import TickerItem from "@/models/TickerItem";

export const dynamic = "force-dynamic";

const bad = (error: string, status = 400) => Response.json({ error }, { status });

export async function GET(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  await ensureDefaultTicker();
  const items = await TickerItem.find().sort({ order: 1, createdAt: 1 }).lean();
  return Response.json({ items });
}

export async function POST(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const body = await req.json().catch(() => null);
  const text = String(body?.text ?? "").trim();
  if (!text) return bad("Cần nhập nội dung bản tin.");
  if (text.length > 300) return bad("Nội dung tối đa 300 ký tự.");
  const href = cleanHref(body?.href);
  if (!href.ok) return bad(href.error);
  const last = await TickerItem.findOne().sort({ order: -1 }).select("order").lean<{ order: number }>();
  const item = await TickerItem.create({ text, href: href.value, order: (last?.order ?? -1) + 1, active: true });
  return Response.json({ item }, { status: 201 });
}

// Body: { id, text?, href?, active?, order? }
export async function PATCH(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const body = await req.json().catch(() => null);
  if (!body?.id) return bad("Thiếu id.");
  const update: Record<string, unknown> = {};
  if (body.text !== undefined) {
    const t = String(body.text).trim();
    if (!t) return bad("Nội dung không được để trống.");
    if (t.length > 300) return bad("Nội dung tối đa 300 ký tự.");
    update.text = t;
  }
  if (body.href !== undefined) {
    const h = cleanHref(body.href);
    if (!h.ok) return bad(h.error);
    update.href = h.value;
  }
  if (typeof body.active === "boolean") update.active = body.active;
  if (typeof body.order === "number") update.order = body.order;
  const before = await TickerItem.findById(body.id).lean();
  const item = await TickerItem.findByIdAndUpdate(body.id, update, { new: true });
  if (!item) return bad("Không tìm thấy mục bản tin.", 404);
  await removeUnusedUploads(before);
  return Response.json({ item });
}

// Body: { id }
export async function DELETE(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const body = await req.json().catch(() => null);
  if (!body?.id) return bad("Thiếu id.");
  const r = await TickerItem.findByIdAndDelete(body.id);
  if (!r) return bad("Không tìm thấy mục bản tin.", 404);
  await removeUnusedUploads(r);
  return Response.json({ ok: true });
}