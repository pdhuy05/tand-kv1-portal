import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { removeUnusedUploads } from "@/lib/uploadCleanup";
import BulletinScreen from "@/models/BulletinScreen";

export const dynamic = "force-dynamic";

type Obj = Record<string, unknown>;
const fail = (error: string, status = 400) => Response.json({ error }, { status });
const clamp = (n: unknown, lo: number, hi: number, def: number) => Math.min(hi, Math.max(lo, Math.round(Number(n)) || def));
const text = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max);

// GET: danh sách màn hình TV + giờ máy chủ (để tính TV nào đang mở)
export async function GET(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const items = await BulletinScreen.find().sort({ createdAt: 1 }).lean();
  return Response.json({ items, serverNow: Date.now() }, { headers: { "Cache-Control": "no-store" } });
}

// POST { name }: tạo màn hình mới, mã thiết bị sinh từ tên (dùng cho /ban-tin?tv=...)
export async function POST(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  const body = await req.json().catch(() => null);
  const name = text(body?.name, 60);
  if (!name) return fail("Hãy nhập tên màn hình.");
  await connectDB();
  const slug = name.toLowerCase().replace(/đ/g, "d").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 50);
  const base = slug.length >= 3 ? slug : `tv-${slug || Date.now().toString(36)}`;
  let deviceId = base;
  for (let i = 2; await BulletinScreen.exists({ deviceId }); i++) deviceId = `${base}-${i}`;
  const item = await BulletinScreen.create({ deviceId, name });
  return Response.json({ item }, { status: 201 });
}

// PATCH { id, identify? | name?, mode?, tabs?, slideMode?, slideFit?, slides? }: chỉ sửa trường được gửi lên
export async function PATCH(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  const body = await req.json().catch(() => null);
  if (!/^[0-9a-f]{24}$/i.test(String(body?.id || ""))) return fail("Thiếu hoặc sai id màn hình.");
  await connectDB();

  const set: Obj = {};
  if (body.identify) set.identifyAt = new Date();
  if (typeof body.name === "string") set.name = text(body.name, 60);
  if (body.mode === "manual" || body.mode === "auto") set.mode = body.mode;
  if (Array.isArray(body.tabs)) {
    set.tabs = (body.tabs as Obj[]).filter((t) => t?.categoryKey).map((t) => ({ categoryKey: text(t.categoryKey, 40).toLowerCase(), seconds: clamp(t.seconds, 5, 3600, 30) }));
  }
  if (["off", "mix", "only"].includes(body.slideMode)) set.slideMode = body.slideMode;
  if (body.slideFit === "contain" || body.slideFit === "cover") set.slideFit = body.slideFit;
  if (Array.isArray(body.slides)) {
    set.slides = (body.slides as Obj[])
      .filter((x) => /^\/(uploads|api\/media)/.test(String(x?.url || "")))
      .map((x) => ({ url: text(x.url, 300), name: text(x.name, 200), type: x.type === "video" ? "video" : "image", seconds: clamp(x.seconds, 3, 3600, 10), active: x.active !== false }));
  }

  const before = await BulletinScreen.findById(body.id).lean();
  const item = await BulletinScreen.findByIdAndUpdate(body.id, { $set: set }, { returnDocument: "after" });
  if (!item) return fail("Không tìm thấy màn hình.", 404);
  if (set.slides) await removeUnusedUploads(before);
  return Response.json({ item });
}

// DELETE { id }
export async function DELETE(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  const body = await req.json().catch(() => null);
  if (!/^[0-9a-f]{24}$/i.test(String(body?.id || ""))) return fail("Thiếu hoặc sai id màn hình.");
  await connectDB();
  const item = await BulletinScreen.findByIdAndDelete(body.id);
  if (!item) return fail("Không tìm thấy màn hình.", 404);
  await removeUnusedUploads(item);
  return Response.json({ ok: true });
}