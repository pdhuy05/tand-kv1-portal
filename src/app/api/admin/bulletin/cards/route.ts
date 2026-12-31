import { NextRequest } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { removeUnusedUploads } from "@/lib/uploadCleanup";
import BulletinCategory from "@/models/BulletinCategory";
import BulletinCard from "@/models/BulletinCard";
import { isBoard } from "@/lib/boards";

export const dynamic = "force-dynamic";

type Att = { url: string; name: string; caption: string; type: "pdf" | "image" | "video" | "doc" };
// Chỉ nhận tệp đã upload lên máy chủ (/uploads/...) hoặc link http(s); loại bỏ dữ liệu lạ
function cleanAttachments(v: unknown): Att[] {
  if (!Array.isArray(v)) return [];
  const out: Att[] = [];
  for (const a of v.slice(0, 30)) {
    const url = String(a?.url || "").trim();
    if (!/^(\/uploads\/|https?:\/\/)/.test(url)) continue;
    const type = a?.type === "pdf" || a?.type === "image" || a?.type === "video" ? a.type : "doc";
    out.push({ url, name: String(a?.name || "").trim().slice(0, 200), caption: String(a?.caption || "").trim().slice(0, 1000), type });
  }
  return out;
}

const PRIORITIES = ["normal", "notice", "urgent"] as const;
type Priority = (typeof PRIORITIES)[number];
const MAX_URGENT = 2; // quá số này thì nhắc người quản trị: nhiều thông báo Khẩn cùng lúc thì cái nào cũng không còn nổi
const cleanPriority = (v: unknown): Priority | undefined => (PRIORITIES as readonly string[]).includes(v as string) ? (v as Priority) : undefined;
// "" / null = bỏ hạn (null); chuỗi ngày hợp lệ = Date; còn lại = bỏ qua (undefined)
const cleanExpires = (v: unknown): Date | null | undefined => {
  if (v === null || v === "") return null;
  if (typeof v !== "string") return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
};
// Trả về lời nhắc nếu số thẻ Khẩn đang hiện vượt giới hạn mềm
async function urgentWarning(item: { priority?: string; active?: boolean } | null): Promise<string | undefined> {
  if (!item || item.priority !== "urgent" || item.active === false) return undefined;
  const n = await BulletinCard.countDocuments({ priority: "urgent", active: true, $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }] });
  return n > MAX_URGENT ? `Đang có ${n} thông báo Khẩn cùng lúc. Nên giữ tối đa ${MAX_URGENT} để thông báo nào cũng còn nổi bật — hãy hạ bớt xuống Lưu ý hoặc đặt ngày hết hạn.` : undefined;
}
const cleanSeconds = (v: unknown): number | undefined => (v != null && v !== "" && Number.isFinite(Number(v)) ? Math.min(120, Math.max(2, Math.round(Number(v)))) : undefined);
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// Gửi ảnh/tệp lên mà bản ghi trả về không có → model/schema trên máy chủ còn bản cũ: báo lỗi rõ thay vì lưu thiếu lặng lẽ
const lostAttachments = (sent: Att[], saved: { attachments?: { caption?: string }[] } | null) =>
  sent.length > 0 &&
  ((saved?.attachments?.length ?? 0) !== sent.length || sent.filter((a) => a.caption).length !== (saved?.attachments || []).filter((a) => a.caption).length);
const STALE = "Máy chủ chưa nhận trường ảnh/tệp (model BulletinCard còn bản cũ). Hãy chép đủ file src/models/BulletinCard.js rồi KHỞI ĐỘNG LẠI server (npm run dev).";
const validIds = (v: unknown): string[] => (Array.isArray(v) ? v.map(String).filter((id) => mongoose.isValidObjectId(id)).slice(0, 500) : []);

/**
 * GET ?category=key&q=từ khóa&status=active|hidden&sort=order|new|old|title&page=1&limit=24
 * - Có `page` → phân trang phía máy chủ, trả { items, total, page, limit, stats }.
 * - Không có `page` → trả toàn bộ (tương thích cũ).
 * `stats` đếm theo phạm vi danh mục đang chọn (không tính ô tìm kiếm / trạng thái): { all, hidden }.
 */
export async function GET(req: NextRequest) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const sp = req.nextUrl.searchParams;
  const categoryKey = (sp.get("category") || "").trim().toLowerCase();
  const q = (sp.get("q") || "").trim().slice(0, 100);
  const status = sp.get("status");
  const sortKey = sp.get("sort") || "order";

  const scope: Record<string, unknown> = categoryKey ? { categoryKey } : {};
  const filter: Record<string, unknown> = { ...scope };
  if (status === "active") filter.active = true;
  if (status === "hidden") filter.active = false;
  if (q) {
    const re = new RegExp(escapeRe(q), "i");
    filter.$or = [{ title: re }, { caption: re }, { "attachments.name": re }];
  }
  // new = mới thêm lên đầu · old = thêm trước lên đầu (đúng thứ tự người quản trị đã thêm) · title = A→Z · order = thứ tự hiển thị
  const sort: Record<string, 1 | -1> = sortKey === "new" ? { createdAt: -1 } : sortKey === "old" ? { createdAt: 1 } : sortKey === "title" ? { title: 1 } : categoryKey ? { order: 1, createdAt: -1 } : { categoryKey: 1, order: 1, createdAt: -1 }; // "Tất cả": card cùng menu nằm liền nhau qua các trang

  if (!sp.has("page")) {
    const items = await BulletinCard.find(filter).sort(sort).lean();
    return Response.json({ items });
  }

  const limit = Math.min(100, Math.max(1, Number(sp.get("limit")) || 24));
  const total = await BulletinCard.countDocuments(filter);
  const pageCount = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(pageCount, Math.max(1, Number(sp.get("page")) || 1));
  const [rows, all, hidden] = await Promise.all([
    BulletinCard.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).lean(),
    BulletinCard.countDocuments(scope),
    BulletinCard.countDocuments({ ...scope, active: false }),
  ]);
  // seq = card này là card được THÊM thứ mấy trong menu của nó (1 = thêm đầu tiên), để phân biệt các card trùng tiêu đề
  const items = await Promise.all(
    (rows as unknown as { categoryKey: string; createdAt?: Date }[]).map(async (r) => ({
      ...r,
      seq: r.createdAt ? await BulletinCard.countDocuments({ categoryKey: r.categoryKey, createdAt: { $lte: r.createdAt } }) : 0,
    })),
  );
  return Response.json({ items, total, page, limit, stats: { all, hidden } });
}

// POST: { categoryKey, title, caption?, imageUrl?, linkUrl?, attachments?, order? }
export async function POST(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const body = await req.json().catch(() => null);
  const categoryKey = String(body?.categoryKey || "").trim().toLowerCase();
  const title = String(body?.title || "").trim();
  if (!categoryKey || !title) return Response.json({ error: "Cần chọn danh mục và nhập tiêu đề." }, { status: 400 });
  if (isBoard(categoryKey)) return Response.json({ error: "Mục này là bảng thông tin, không nhận card. Hãy chọn menu khác." }, { status: 400 });
  if (!(await BulletinCategory.exists({ key: categoryKey }))) return Response.json({ error: "Danh mục không tồn tại." }, { status: 400 });

  const last = await BulletinCard.findOne({ categoryKey }).sort({ order: -1 }).select("order").lean<{ order: number }>();
  const atts = cleanAttachments(body?.attachments);
  const item = await BulletinCard.create({
    categoryKey,
    title,
    caption: String(body?.caption || "").trim(),
    imageUrl: String(body?.imageUrl || "").trim(),
    linkUrl: String(body?.linkUrl || "").trim(),
    attachments: atts,
    slideSeconds: cleanSeconds(body?.slideSeconds) ?? 8,
    priority: cleanPriority(body?.priority) ?? "normal",
    pinned: body?.pinned === true,
    expiresAt: cleanExpires(body?.expiresAt) ?? null,
    order: body?.order != null && body.order !== "" && Number.isFinite(Number(body.order)) ? Number(body.order) : (last?.order ?? -1) + 1,
    active: true,
  });
  if (lostAttachments(atts, item)) return Response.json({ error: STALE }, { status: 500 });
  return Response.json({ item, warn: await urgentWarning(item) }, { status: 201 });
}

// PATCH: { id, ...changes } — đổi categoryKey = chuyển card sang danh mục khác
// PATCH hàng loạt: { ids: [...], active?: boolean, categoryKey?: string }
export async function PATCH(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const body = await req.json().catch(() => null);

  if (Array.isArray(body?.ids)) {
    const ids = validIds(body.ids);
    if (!ids.length) return Response.json({ error: "Chưa chọn card nào." }, { status: 400 });
    const u: Record<string, unknown> = {};
    if (typeof body.active === "boolean") u.active = body.active;
    let target = "";
    if (typeof body.categoryKey === "string" && body.categoryKey.trim()) {
      target = body.categoryKey.trim().toLowerCase();
      if (isBoard(target!)) return Response.json({ error: "Mục này là bảng thông tin, không nhận card. Hãy chọn menu khác." }, { status: 400 });
      if (!(await BulletinCategory.exists({ key: target }))) return Response.json({ error: "Danh mục không tồn tại." }, { status: 400 });
      u.categoryKey = target;
    }
    if (!Object.keys(u).length) return Response.json({ error: "Không có thay đổi nào." }, { status: 400 });
    // Card đổi danh mục: gỡ khỏi bố cục của danh mục cũ
    const moved = target ? await BulletinCard.find({ _id: { $in: ids }, categoryKey: { $ne: target } }).select("categoryKey").lean<{ _id: unknown; categoryKey: string }[]>() : [];
    const res = await BulletinCard.updateMany({ _id: { $in: ids } }, u);
    const byCat = new Map<string, unknown[]>();
    for (const m of moved) byCat.set(m.categoryKey, [...(byCat.get(m.categoryKey) || []), m._id]);
    for (const [key, list] of byCat) await BulletinCategory.updateOne({ key }, { $pull: { blocks: { cardId: { $in: list } } } });
    return Response.json({ ok: true, modified: res.modifiedCount });
  }

  if (!body?.id) return Response.json({ error: "Thiếu id card." }, { status: 400 });
  const u: Record<string, unknown> = {};
  if (typeof body.title === "string" && body.title.trim()) u.title = body.title.trim();
  if (typeof body.caption === "string") u.caption = body.caption.trim();
  if (typeof body.imageUrl === "string") u.imageUrl = body.imageUrl.trim();
  if (typeof body.linkUrl === "string") u.linkUrl = body.linkUrl.trim();
  if (Array.isArray(body.attachments)) u.attachments = cleanAttachments(body.attachments);
  const secs = cleanSeconds(body.slideSeconds);
  if (secs !== undefined) u.slideSeconds = secs;
  if (body.order != null && Number.isFinite(Number(body.order))) u.order = Number(body.order);
  if (typeof body.active === "boolean") u.active = body.active;
  const pr = cleanPriority(body.priority);
  if (pr !== undefined) u.priority = pr;
  if (typeof body.pinned === "boolean") u.pinned = body.pinned;
  if ("expiresAt" in body) { const ex = cleanExpires(body.expiresAt); if (ex !== undefined) u.expiresAt = ex; }
  if (typeof body.categoryKey === "string" && body.categoryKey.trim()) {
    const k = body.categoryKey.trim().toLowerCase();
    if (isBoard(k)) return Response.json({ error: "Mục này là bảng thông tin, không nhận card. Hãy chọn menu khác." }, { status: 400 });
    if (!(await BulletinCategory.exists({ key: k }))) return Response.json({ error: "Danh mục không tồn tại." }, { status: 400 });
    u.categoryKey = k;
  }
  const before = await BulletinCard.findById(body.id).select("categoryKey imageUrl linkUrl attachments").lean<{ categoryKey: string }>();
  const item = await BulletinCard.findByIdAndUpdate(body.id, u, { new: true });
  if (!item) return Response.json({ error: "Không tìm thấy card." }, { status: 404 });
  // Chuyển sang danh mục khác thì gỡ khối của card khỏi layout danh mục cũ
  if (before && before.categoryKey !== item.categoryKey) {
    await BulletinCategory.updateOne({ key: before.categoryKey }, { $pull: { blocks: { cardId: item._id } } });
  }
  if (Array.isArray(body.attachments) && lostAttachments(cleanAttachments(body.attachments), item)) return Response.json({ error: STALE }, { status: 500 });
  await removeUnusedUploads(before); // tệp vừa bị gỡ/thay khỏi card
  return Response.json({ item, warn: await urgentWarning(item) });
}

// DELETE: { id }  hoặc xóa hàng loạt { ids: [...] }
export async function DELETE(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const body = await req.json().catch(() => null);

  if (Array.isArray(body?.ids)) {
    const ids = validIds(body.ids);
    if (!ids.length) return Response.json({ error: "Chưa chọn card nào." }, { status: 400 });
    const cards = await BulletinCard.find({ _id: { $in: ids } }).select("categoryKey imageUrl linkUrl attachments").lean<{ _id: unknown; categoryKey: string }[]>();
    const res = await BulletinCard.deleteMany({ _id: { $in: ids } });
    const byCat = new Map<string, unknown[]>();
    for (const c of cards) byCat.set(c.categoryKey, [...(byCat.get(c.categoryKey) || []), c._id]);
    for (const [key, list] of byCat) await BulletinCategory.updateOne({ key }, { $pull: { blocks: { cardId: { $in: list } } } });
    await removeUnusedUploads(cards);
    return Response.json({ ok: true, deleted: res.deletedCount });
  }

  if (!body?.id) return Response.json({ error: "Thiếu id card." }, { status: 400 });
  const item = await BulletinCard.findByIdAndDelete(body.id);
  if (!item) return Response.json({ error: "Không tìm thấy card." }, { status: 404 });
  await BulletinCategory.updateOne({ key: item.categoryKey }, { $pull: { blocks: { cardId: item._id } } });
  await removeUnusedUploads(item);
  return Response.json({ ok: true });
}