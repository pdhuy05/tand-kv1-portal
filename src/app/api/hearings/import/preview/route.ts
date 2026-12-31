import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { parseHearingExcel } from "@/lib/parseHearingExcel";
import { toOutput } from "@/lib/hearingQuery";
import Hearing from "@/models/Hearing";
import CaseCategory from "@/models/CaseCategory";

export const runtime = "nodejs";
export const maxDuration = 60;

// Bước 1: đọc thử file, CHƯA ghi vào DB
export async function POST(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File) || !/\.xlsx$/i.test(file.name)) {
    return Response.json({ error: "Hãy chọn file Excel .xlsx." }, { status: 400 });
  }
  if (file.size > 10 * 1024 * 1024) {
    return Response.json({ error: "File quá lớn (tối đa 10 MB)." }, { status: 400 });
  }

  try {
    await connectDB();
    const result = await parseHearingExcel(Buffer.from(await file.arrayBuffer()));
    const keys = result.rows.map((r: { dedupeKey: string }) => r.dedupeKey);
    const existing = await Hearing.countDocuments({ dedupeKey: { $in: keys } });
    const existingInSameDays = await Hearing.countDocuments({ dateKey: { $in: result.stats.dates } });

    // Mã loại án chưa có trong Danh mục loại án: sẽ được tự thêm khi nhập
    const codeCounts = result.stats.caseCodeCounts as Record<string, number>;
    const declared = new Set(
      (await CaseCategory.find({ code: { $in: Object.keys(codeCounts) } }).select("code").lean<{ code: string }[]>()).map((c) => c.code),
    );
    const newCategories = Object.keys(codeCounts)
      .filter((code) => !declared.has(code))
      .sort()
      .map((code) => ({ code, count: codeCounts[code] }));

    return Response.json({
      filename: file.name,
      newCategories,
      stats: { ...result.stats, wouldUpdate: existing, wouldInsert: keys.length - existing, existingInSameDays },
      errors: result.errors.slice(0, 100),
      warnings: result.warnings.slice(0, 100),
      sample: result.rows.slice(0, 15).map((d: object) => toOutput(d, true)),
    });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : "Không đọc được file." }, { status: 400 });
  }
}