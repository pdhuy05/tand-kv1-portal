import { NextRequest } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import BulletinCategory from "@/models/BulletinCategory";
import BulletinCard from "@/models/BulletinCard";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ key: string }> };
type ItemIn = { cardId?: string; x?: number; y?: number; w?: number; h?: number };
type BlockDoc = { cardId: unknown; x: number; y: number; w: number; h: number };

const clamp = (n: unknown, lo: number, hi: number, def: number) => {
  const v = Math.round(Number(n));
  return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def;
};

// GET: cấu hình bố cục của 1 danh mục + các card thuộc danh mục đó
export async function GET(req: NextRequest, { params }: Ctx) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const key = (await params).key.toLowerCase();
  const cat = await BulletinCategory.findOne({ key }).lean<{ key: string; label: string; columns: number; layoutMode?: string; gridCols?: number; rowHeight?: number; fit?: string; blocks?: BlockDoc[] }>();
  if (!cat) return Response.json({ error: "Không tìm thấy danh mục." }, { status: 404 });
  const cards = await BulletinCard.find({ categoryKey: key }).sort({ order: 1, createdAt: -1 }).select("title imageUrl attachments active").lean();
  return Response.json({
    category: {
      key: cat.key,
      label: cat.label,
      columns: cat.columns || 2,
      layoutMode: cat.layoutMode || "auto",
      gridCols: cat.gridCols || 12,
      rowHeight: cat.rowHeight || 60,
      fit: cat.fit || "contain",
      blocks: (cat.blocks || []).map((b) => ({ cardId: String(b.cardId), x: b.x, y: b.y, w: b.w, h: b.h })),
    },
    // Ảnh bìa: ảnh chính → ảnh đầu tiên trong tệp đính kèm → PDF đầu tiên → video đầu tiên (PDF/video được vẽ khung hình đầu ở trình thiết kế)
    cards: cards.map((c) => {
      const atts = (c.attachments || []) as { type?: string; url?: string }[];
      const pick = (t: string) => atts.find((a) => a.type === t && a.url);
      const cover = c.imageUrl ? { url: c.imageUrl, type: "image" } : pick("image") || pick("pdf") || pick("video");
      return { _id: c._id, title: c.title, active: c.active, imageUrl: c.imageUrl || pick("image")?.url || "", coverUrl: cover?.url || "", coverType: cover?.type || "" };
    }),
  });
}

// PUT: { mode, columns?, cols, rowHeight, fit, items: [{cardId,x,y,w,h}] }
export async function PUT(req: NextRequest, { params }: Ctx) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();
  const key = (await params).key.toLowerCase();
  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.items)) return Response.json({ error: "Dữ liệu bố cục không hợp lệ." }, { status: 400 });
  if (!(await BulletinCategory.exists({ key }))) return Response.json({ error: "Không tìm thấy danh mục." }, { status: 404 });

  const gridCols = clamp(body.cols, 4, 24, 12);
  const wanted = (body.items as ItemIn[]).filter((it) => it && it.cardId && mongoose.isValidObjectId(it.cardId));
  // Chỉ nhận card thật sự thuộc danh mục này, mỗi card tối đa 1 khối
  const valid = new Set((await BulletinCard.find({ categoryKey: key, _id: { $in: wanted.map((it) => it.cardId) } }).select("_id").lean()).map((c) => String(c._id)));
  const seen = new Set<string>();
  const blocks = wanted
    .filter((it) => valid.has(String(it.cardId)) && !seen.has(String(it.cardId)) && seen.add(String(it.cardId)))
    .map((it) => {
      const w = clamp(it.w, 1, gridCols, 1);
      return { cardId: it.cardId, w, x: Math.min(clamp(it.x, 0, 100, 0), gridCols - w), y: clamp(it.y, 0, 1000, 0), h: clamp(it.h, 1, 100, 1) };
    });

  const update: Record<string, unknown> = {
    layoutMode: body.mode === "custom" && blocks.length > 0 ? "custom" : "auto",
    gridCols,
    rowHeight: clamp(body.rowHeight, 30, 200, 60),
    fit: body.fit === "cover" ? "cover" : "contain",
    blocks,
  };
  if (body.columns != null) update.columns = clamp(body.columns, 1, 4, 2);

  const cat = await BulletinCategory.findOneAndUpdate({ key }, update, { new: true }).lean<{ layoutMode?: string; blocks?: unknown[] } | null>();
  // Kiểm tra đã ghi thật: nếu máy chủ còn dùng cấu trúc dữ liệu cũ thì các trường bố cục bị bỏ qua mà không báo lỗi
  if (!cat || cat.layoutMode !== update.layoutMode || (cat.blocks?.length ?? 0) !== blocks.length) {
    return Response.json({ error: "Máy chủ chưa nạp cấu trúc dữ liệu mới nên chưa lưu được bố cục. Hãy tắt rồi chạy lại máy chủ (npm run dev, hoặc build và khởi động lại) rồi lưu lần nữa." }, { status: 500 });
  }
  return Response.json({ ok: true, layoutMode: cat.layoutMode });
}