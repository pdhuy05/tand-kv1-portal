import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { removeUnusedUploads } from "@/lib/uploadCleanup";
import Section from "@/models/Section";
import Posting from "@/models/Posting";
import Layout from "@/models/Layout";
import { slugify } from "@/lib/slug";

export const dynamic = "force-dynamic";

type SectionDoc = {
  _id: unknown;
  key: string;
  label: string;
  description: string;
  kind: string;
  order: number;
  active: boolean;
};

// GET: danh sách danh mục kèm số bài niêm yết đang có (để cảnh báo trước khi xóa)
export async function GET(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();

  const [sections, counts] = await Promise.all([
    Section.find().sort({ order: 1, label: 1 }).lean<SectionDoc[]>(),
    Posting.aggregate([{ $group: { _id: "$sectionKey", n: { $sum: 1 } } }]),
  ]);
  const countMap = Object.fromEntries(counts.map((c: { _id: string; n: number }) => [c._id, c.n]));

  return Response.json({
    items: sections.map((s) => ({ ...s, postingCount: countMap[s.key] || 0 })),
  });
}

// POST: tạo danh mục nội dung mới. Body: { label, key?, description? }
export async function POST(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();

  const body = await req.json().catch(() => null);
  const label = String(body?.label || "").trim();
  if (!label) return Response.json({ error: "Cần nhập tên danh mục." }, { status: 400 });

  const key = slugify(String(body?.key || label));
  if (!key) return Response.json({ error: "Không tạo được mã danh mục từ tên đã nhập." }, { status: 400 });

  const exists = await Section.findOne({ key });
  if (exists) return Response.json({ error: `Mã danh mục "${key}" đã tồn tại.` }, { status: 409 });

  const last = await Section.findOne().sort({ order: -1 }).select("order").lean<{ order: number }>();
  const item = await Section.create({
    key,
    label,
    description: String(body?.description || "").trim(),
    order: (last?.order ?? -1) + 1,
    active: true,
  });

  return Response.json({ item }, { status: 201 });
}

// PATCH: sửa nhãn/mô tả/bật-tắt/thứ tự. Body: { id, ...changes }
export async function PATCH(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();

  const body = await req.json().catch(() => null);
  if (!body?.id) return Response.json({ error: "Thiếu id danh mục." }, { status: 400 });

  const update: Record<string, unknown> = {};
  if (typeof body.label === "string" && body.label.trim()) update.label = body.label.trim();
  if (typeof body.description === "string") update.description = body.description.trim();
  if (typeof body.active === "boolean") update.active = body.active;
  if (typeof body.order === "number") update.order = body.order;

  const item = await Section.findByIdAndUpdate(body.id, update, { new: true });
  if (!item) return Response.json({ error: "Không tìm thấy danh mục." }, { status: 404 });
  return Response.json({ item });
}

// DELETE: xóa danh mục. Body: { id, cascade? }
// - Danh mục chưa có bài: xóa luôn.
// - Danh mục còn bài: chỉ xóa khi gửi cascade: true (xóa cả các bài đăng và layout của danh mục đó).
export async function DELETE(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();

  const body = await req.json().catch(() => null);
  if (!body?.id) return Response.json({ error: "Thiếu id danh mục." }, { status: 400 });

  const section = await Section.findById(body.id);
  if (!section) return Response.json({ error: "Không tìm thấy danh mục." }, { status: 404 });

  const used = await Posting.countDocuments({ sectionKey: section.key });
  if (used > 0 && !body.cascade) {
    return Response.json(
      { error: `Danh mục "${section.label}" còn ${used} bài đăng. Cần xác nhận xóa cả các bài này.` },
      { status: 409 },
    );
  }

  const removed = await Posting.find({ sectionKey: section.key }).lean();
  if (used > 0) await Posting.deleteMany({ sectionKey: section.key });
  await Layout.deleteOne({ sectionKey: section.key });
  await section.deleteOne();
  await removeUnusedUploads(removed);
  return Response.json({ ok: true, deletedPostings: used });
}