import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { slugify } from "@/lib/slug";
import BulletinCategory from "@/models/BulletinCategory";
import BulletinCard from "@/models/BulletinCard";

export const dynamic = "force-dynamic";

const clampCols = (n: unknown) => Math.min(4, Math.max(1, Math.round(Number(n)) || 2));

// GET: toàn bộ danh mục (kể cả đang ẩn) kèm số card
export async function GET(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const [items, counts] = await Promise.all([
    BulletinCategory.find().sort({ order: 1, createdAt: 1 }).lean(),
    BulletinCard.aggregate([{ $group: { _id: "$categoryKey", n: { $sum: 1 } } }]),
  ]);
  const map = new Map<string, number>(counts.map((c: { _id: string; n: number }) => [c._id, c.n] as [string, number]));
  return Response.json({ items: items.map((i) => ({ ...i, cardCount: map.get(i.key) || 0 })) });
}

// POST: { label, key?, description?, icon?, columns?, order? }
export async function POST(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const body = await req.json().catch(() => null);
  const label = String(body?.label || "").trim();
  if (!label) return Response.json({ error: "Cần nhập tên danh mục." }, { status: 400 });
  const key = slugify(String(body?.key || label));
  if (!key) return Response.json({ error: "Tên danh mục không tạo được đường dẫn hợp lệ." }, { status: 400 });
  if (await BulletinCategory.exists({ key })) return Response.json({ error: `Đã có danh mục dùng đường dẫn "${key}".` }, { status: 409 });

  const last = await BulletinCategory.findOne().sort({ order: -1 }).select("order").lean<{ order: number }>();
  const item = await BulletinCategory.create({
    key,
    label,
    description: String(body?.description || "").trim(),
    icon: String(body?.icon || "news").trim(),
    columns: clampCols(body?.columns),
    order: Number.isFinite(Number(body?.order)) && body?.order !== "" && body?.order != null ? Number(body.order) : (last?.order ?? -1) + 1,
    active: true,
  });
  return Response.json({ item }, { status: 201 });
}

// PATCH: { id, label?, description?, icon?, columns?, order?, active? } (key không đổi để card không bị mồ côi)
export async function PATCH(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const body = await req.json().catch(() => null);
  if (!body?.id) return Response.json({ error: "Thiếu id danh mục." }, { status: 400 });
  const u: Record<string, unknown> = {};
  if (typeof body.label === "string" && body.label.trim()) u.label = body.label.trim();
  if (typeof body.description === "string") u.description = body.description.trim();
  if (typeof body.icon === "string" && body.icon.trim()) u.icon = body.icon.trim();
  if (body.columns != null) u.columns = clampCols(body.columns);
  if (body.order != null && Number.isFinite(Number(body.order))) u.order = Number(body.order);
  if (typeof body.active === "boolean") u.active = body.active;
  const item = await BulletinCategory.findByIdAndUpdate(body.id, u, { new: true });
  if (!item) return Response.json({ error: "Không tìm thấy danh mục." }, { status: 404 });
  return Response.json({ item });
}

// DELETE: { id } — chặn khi còn card, tránh mất card không rõ lý do
export async function DELETE(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const body = await req.json().catch(() => null);
  const cat = body?.id ? await BulletinCategory.findById(body.id) : null;
  if (!cat) return Response.json({ error: "Không tìm thấy danh mục." }, { status: 404 });
  const n = await BulletinCard.countDocuments({ categoryKey: cat.key });
  if (n > 0) return Response.json({ error: `Danh mục còn ${n} card. Hãy chuyển hoặc xóa card trước (hoặc tắt hiển thị danh mục).` }, { status: 409 });
  await cat.deleteOne();
  return Response.json({ ok: true });
}