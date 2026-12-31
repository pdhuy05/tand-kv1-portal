import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import CaseCategory from "@/models/CaseCategory";
import Hearing from "@/models/Hearing";
import { ensureDefaultCategories, syncCategoriesFromHearings } from "@/lib/seedCategories";
import { DEFAULT_COLOR, parseColor } from "@/lib/palette";

export const dynamic = "force-dynamic";

type CategoryDoc = {
  _id: unknown;
  code: string;
  label: string;
  color: string;
  order: number;
  active: boolean;
  isDefault: boolean;
};

// GET: danh sách danh mục kèm số phiên xét xử đang dùng mỗi mã (để cảnh báo trước khi xóa)
export async function GET(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  await ensureDefaultCategories();
  await syncCategoriesFromHearings();

  const [cats, counts] = await Promise.all([
    CaseCategory.find().sort({ order: 1, label: 1 }).lean<CategoryDoc[]>(),
    Hearing.aggregate([{ $group: { _id: "$caseTypeCode", n: { $sum: 1 } } }]),
  ]);
  const countMap = Object.fromEntries(counts.map((c: { _id: string | null; n: number }) => [c._id, c.n]));

  return Response.json({
    items: cats.map((c) => ({ ...c, hearingCount: countMap[c.code] || 0 })),
  });
}

// POST: tạo danh mục mới — bước đầu để mở rộng thêm loại án / danh mục dữ liệu khác về sau
export async function POST(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();

  let body: { code?: string; label?: string; color?: string };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Dữ liệu gửi lên không hợp lệ." }, { status: 400 });
  }

  const code = String(body.code || "").trim().toUpperCase();
  const label = String(body.label || "").trim();
  if (!code || !label) return Response.json({ error: "Cần nhập mã và tên danh mục." }, { status: 400 });
  if (!/^[A-Z0-9]{1,12}$/.test(code)) {
    return Response.json({ error: "Mã danh mục chỉ gồm chữ in hoa/số, tối đa 12 ký tự (vd: PS, TC)." }, { status: 400 });
  }

  const exists = await CaseCategory.findOne({ code });
  if (exists) return Response.json({ error: `Mã "${code}" đã tồn tại.` }, { status: 409 });

  // Màu: mã hex tùy ý (#rrggbb). Bỏ trống → xám mặc định.
  let color = DEFAULT_COLOR;
  if (body.color !== undefined && body.color !== "") {
    const parsed = parseColor(body.color);
    if (!parsed) return Response.json({ error: "Màu không hợp lệ. Hãy dùng mã dạng #RRGGBB (vd: #7C3AED)." }, { status: 400 });
    color = parsed;
  }

  const last = await CaseCategory.findOne().sort({ order: -1 }).select("order").lean<{ order: number }>();
  const item = await CaseCategory.create({
    code,
    label,
    color,
    order: (last?.order ?? -1) + 1,
    active: true,
  });

  return Response.json({ item }, { status: 201 });
}

// PATCH: sửa nhãn / màu / bật-tắt / thứ tự. Body: { id, ...changes }
export async function PATCH(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();

  const body = await req.json().catch(() => null);
  if (!body?.id) return Response.json({ error: "Thiếu id danh mục." }, { status: 400 });

  const update: Record<string, unknown> = {};
  if (typeof body.label === "string" && body.label.trim()) update.label = body.label.trim();
  if (body.color !== undefined) {
    const parsed = parseColor(body.color);
    if (!parsed) return Response.json({ error: "Màu không hợp lệ. Hãy dùng mã dạng #RRGGBB (vd: #7C3AED)." }, { status: 400 });
    update.color = parsed;
  }
  if (typeof body.active === "boolean") update.active = body.active;
  if (typeof body.order === "number") update.order = body.order;

  const item = await CaseCategory.findByIdAndUpdate(body.id, update, { new: true });
  if (!item) return Response.json({ error: "Không tìm thấy danh mục." }, { status: 404 });
  return Response.json({ item });
}

// DELETE: chỉ xóa được khi chưa có phiên xét xử nào dùng mã đó. Body: { id }
export async function DELETE(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();

  const body = await req.json().catch(() => null);
  if (!body?.id) return Response.json({ error: "Thiếu id danh mục." }, { status: 400 });

  const cat = await CaseCategory.findById(body.id);
  if (!cat) return Response.json({ error: "Không tìm thấy danh mục." }, { status: 404 });

  const used = await Hearing.countDocuments({ caseTypeCode: cat.code });
  if (used > 0) {
    return Response.json(
      { error: `Không thể xóa: còn ${used} phiên xét xử đang dùng mã "${cat.code}". Hãy tắt hiển thị thay vì xóa.` },
      { status: 409 },
    );
  }

  await cat.deleteOne();
  return Response.json({ ok: true });
}