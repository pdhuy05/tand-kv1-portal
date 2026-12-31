import { connectDB } from "@/lib/db";
import { CASE_TYPES } from "@/lib/normalize";
import { ensureDefaultCategories, syncCategoriesFromHearings } from "@/lib/seedCategories";
import Hearing from "@/models/Hearing";
import { rateLimit, tooMany } from "@/lib/rateLimit";
import { clientIp } from "@/lib/clientIp";
import CaseCategory from "@/models/CaseCategory";

export const dynamic = "force-dynamic";

type CategoryLean = { code: string; label: string; color: string };

// Dữ liệu cho các ô lọc
export async function GET(req: Request) {
  const rl = await rateLimit(`facets:${clientIp(req)}`, 120, 60_000);
  if (!rl.ok) return tooMany(rl.retryAfter);
  await connectDB();
  await ensureDefaultCategories();
  await syncCategoriesFromHearings(); // mã án đã nhập nhưng chưa có danh mục (vd HSVTN) → tự thêm

  const [rooms, codes, judges, clerks, first, last, updated, categories] = await Promise.all([
    Hearing.distinct("roomLabel"),
    Hearing.distinct("caseTypeCode"),
    Hearing.distinct("judge"),
    Hearing.distinct("clerk"),
    Hearing.findOne().sort({ dateKey: 1 }).select("dateKey").lean(),
    Hearing.findOne().sort({ dateKey: -1 }).select("dateKey").lean(),
    Hearing.findOne().sort({ updatedAt: -1 }).select("updatedAt").lean(),
    CaseCategory.find({ active: true }).sort({ order: 1, label: 1 }).lean<CategoryLean[]>(),
  ]);

  const vi = (a: string, b: string) => a.localeCompare(b, "vi");
  const labels = CASE_TYPES as Record<string, string>;
  const presentCodes = codes.filter(Boolean) as string[];

  // Ưu tiên thứ tự & nhãn/màu do quản trị đặt; mã lạ (chưa khai báo danh mục, hoặc danh mục đang tắt)
  // vẫn được liệt kê để không mất dữ liệu, xếp cuối theo alphabet.
  const declaredCodes = new Set(categories.map((c) => c.code));
  const known = categories.filter((c) => presentCodes.includes(c.code));
  const unknown = presentCodes.filter((code) => !declaredCodes.has(code)).sort(vi);

  const caseTypes = [
    ...known.map((c) => ({ code: c.code, label: c.label, color: c.color })),
    ...unknown.map((code) => ({ code, label: labels[code] || code, color: "slate" })),
  ];

  return Response.json({
    rooms: rooms.filter(Boolean).sort(vi),
    caseTypes,
    judges: judges.filter(Boolean).sort(vi),
    clerks: clerks.filter(Boolean).sort(vi),
    dateRange: { from: first?.dateKey ?? null, to: last?.dateKey ?? null },
    lastUpdated: updated?.updatedAt ?? null, // lần import gần nhất
  }, {
    // Dữ liệu này hiếm đổi (chỉ khi nhập lịch mới): cho phép dùng lại 30 giây để giảm tải cơ sở dữ liệu.
    headers: { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60" },
  });
}