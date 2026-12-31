import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import Layout from "@/models/Layout";
import Section from "@/models/Section";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ key: string }> };
type LayoutItemInput = { postingId?: string; x?: number; y?: number; w?: number; h?: number };

// GET: cấu hình layout hiện tại của 1 danh mục (rỗng nếu chưa thiết kế)
export async function GET(req: NextRequest, { params }: Ctx) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const { key } = await params;
  const sectionKey = key.toLowerCase();

  const section = await Section.findOne({ key: sectionKey }).lean();
  if (!section) return Response.json({ error: "Không tìm thấy danh mục." }, { status: 404 });

  const layout = await Layout.findOne({ sectionKey }).lean();
  return Response.json({
    section,
    layout: layout || { sectionKey, cols: 12, rowHeight: 36, items: [] },
  });
}

// PUT: lưu cấu hình layout. Body: { cols?, rowHeight?, items: [{postingId,x,y,w,h}] }
// items rỗng = xóa layout tùy chỉnh, trang public rơi về danh sách mặc định.
export async function PUT(req: NextRequest, { params }: Ctx) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const { key } = await params;
  const sectionKey = key.toLowerCase();

  const section = await Section.findOne({ key: sectionKey }).lean();
  if (!section) return Response.json({ error: "Không tìm thấy danh mục." }, { status: 404 });

  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.items)) {
    return Response.json({ error: "Dữ liệu layout không hợp lệ." }, { status: 400 });
  }

  const items = (body.items as LayoutItemInput[])
    .filter((it) => it && it.postingId)
    .map((it) => ({
      postingId: it.postingId,
      x: Math.max(0, Number(it.x) || 0),
      y: Math.max(0, Number(it.y) || 0),
      w: Math.max(1, Number(it.w) || 1),
      h: Math.max(1, Number(it.h) || 1),
    }));

  const layout = await Layout.findOneAndUpdate(
    { sectionKey },
    { sectionKey, cols: Number(body.cols) || 12, rowHeight: Number(body.rowHeight) || 36, items },
    { new: true, upsert: true },
  );

  return Response.json({ layout });
}