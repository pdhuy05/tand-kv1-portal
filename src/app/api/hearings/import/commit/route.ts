import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { parseHearingExcel } from "@/lib/parseHearingExcel";
import Hearing from "@/models/Hearing";
import ImportBatch from "@/models/ImportBatch";
import { ensureCategoriesForCodes } from "@/lib/seedCategories";

export const runtime = "nodejs";
export const maxDuration = 120;

const CHUNK = 500;

// Bước 2: ghi vào DB. Gửi lại đúng file kèm mode = upsert | replace
//   upsert : trùng (ngày+giờ+phòng+số hồ sơ) thì cập nhật, chưa có thì thêm
//   replace: xóa lịch của các NGÀY có trong file rồi nạp lại
export async function POST(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  const form = await req.formData();
  const file = form.get("file");
  const mode = form.get("mode") === "replace" ? "replace" : "upsert";
  if (!(file instanceof File) || !/\.xlsx$/i.test(file.name)) {
    return Response.json({ error: "Hãy chọn file Excel .xlsx." }, { status: 400 });
  }
  if (file.size > 10 * 1024 * 1024) {
    return Response.json({ error: "File quá lớn (tối đa 10 MB)." }, { status: 400 });
  }

  try {
    await connectDB();
    const result = await parseHearingExcel(Buffer.from(await file.arrayBuffer()));
    if (!result.rows.length) {
      return Response.json({ error: "Không có dòng hợp lệ nào để nhập.", errors: result.errors.slice(0, 50) }, { status: 422 });
    }

    const batch = await ImportBatch.create({
      filename: file.name,
      mode,
      totalRows: result.rows.length,
      errorRows: result.errors.length,
      dateFrom: result.stats.dateFrom,
      dateTo: result.stats.dateTo,
    });

    let deleted = 0;
    if (mode === "replace") {
      const del = await Hearing.deleteMany({ dateKey: { $in: result.stats.dates } });
      deleted = del.deletedCount || 0;
    }

    let inserted = 0;
    let updated = 0;
    for (let i = 0; i < result.rows.length; i += CHUNK) {
      const ops = result.rows.slice(i, i + CHUNK).map((doc: { dedupeKey: string }) => ({
        updateOne: {
          filter: { dedupeKey: doc.dedupeKey },
          update: { $set: { ...doc, importBatchId: batch._id } },
          upsert: true,
        },
      }));
      const r = await Hearing.bulkWrite(ops, { ordered: false });
      inserted += r.upsertedCount || 0;
      updated += r.modifiedCount || 0;
    }

    Object.assign(batch, { inserted, updated, deleted });
    await batch.save();

    // Mã loại án chưa có trong Danh mục loại án thì tự thêm (lỗi ở bước này không làm hỏng lần nhập)
    let newCategories: string[] = [];
    try {
      newCategories = await ensureCategoriesForCodes(Object.keys(result.stats.caseCodeCounts || {}));
    } catch {
      /* facets sẽ tự bổ sung ở lần tải trang sau */
    }

    return Response.json({ ok: true, batchId: batch._id, mode, inserted, updated, deleted, skippedErrorRows: result.errors.length, newCategories });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Không nhập được file." }, { status: 400 });
  }
}