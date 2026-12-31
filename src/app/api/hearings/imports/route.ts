import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import Hearing from "@/models/Hearing";
import ImportBatch from "@/models/ImportBatch";

export const dynamic = "force-dynamic";

// GET: lịch sử import (kèm số lịch hiện còn của từng lần nhập) + thống kê lịch theo tháng (chỉ quản trị)
export async function GET(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();

  const batches = await ImportBatch.find().sort({ createdAt: -1 }).limit(50).lean();

  // Mỗi lịch nhớ lần nhập GẦN NHẤT đã ghi vào nó (importBatchId), nên đếm theo đó cho biết
  // "xóa lần nhập này sẽ mất bao nhiêu lịch".
  const live = await Hearing.aggregate([
    { $match: { importBatchId: { $in: batches.map((b: { _id: unknown }) => b._id) } } },
    { $group: { _id: "$importBatchId", n: { $sum: 1 } } },
  ]);
  const liveMap = new Map<string, number>(live.map((x: { _id: unknown; n: number }) => [String(x._id), x.n]));
  const items = batches.map((b: { _id: unknown }) => ({ ...b, liveCount: liveMap.get(String(b._id)) ?? 0 }));

  const months = await Hearing.aggregate([
    { $group: { _id: { $substrCP: ["$dateKey", 0, 7] }, count: { $sum: 1 }, days: { $addToSet: "$dateKey" } } },
    { $project: { _id: 0, month: "$_id", count: 1, days: { $size: "$days" } } },
    { $sort: { month: -1 } },
  ]);

  return Response.json({ items, months });
}

// DELETE: { batchId } xóa các lịch thuộc một lần nhập (và dòng nhật ký của nó)
//         { month: "2026-09" } xóa toàn bộ lịch của một tháng
export async function DELETE(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  const body = await req.json().catch(() => ({}));

  try {
    await connectDB();

    if (typeof body.month === "string") {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(body.month)) {
        return Response.json({ error: "Tháng không hợp lệ (dạng YYYY-MM)." }, { status: 400 });
      }
      // dateKey là chuỗi "YYYY-MM-DD" nên so sánh chuỗi = so sánh ngày
      const del = await Hearing.deleteMany({ dateKey: { $gte: `${body.month}-01`, $lte: `${body.month}-31` } });
      return Response.json({ ok: true, deleted: del.deletedCount || 0 });
    }

    if (typeof body.batchId === "string") {
      if (!mongoose.isValidObjectId(body.batchId)) {
        return Response.json({ error: "Mã lần nhập không hợp lệ." }, { status: 400 });
      }
      const del = await Hearing.deleteMany({ importBatchId: body.batchId });
      await ImportBatch.deleteOne({ _id: body.batchId });
      return Response.json({ ok: true, deleted: del.deletedCount || 0 });
    }

    return Response.json({ error: "Thiếu batchId hoặc month." }, { status: 400 });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Không xóa được." }, { status: 500 });
  }
}