import { connectDB } from "@/lib/db";
import BulletinScreen from "@/models/BulletinScreen";

export const dynamic = "force-dynamic";

const ID_RE = /^[a-z0-9][a-z0-9_-]{2,59}$/;
const MAX_SCREENS = 100; // chặn việc ai đó gọi bậy tạo ra vô hạn màn hình
const HEADERS = { "Cache-Control": "no-store" };

type SlideLean = { url: string; type?: string; seconds?: number; active?: boolean };
type Lean = { name?: string; mode?: string; tabs?: { categoryKey: string; seconds: number }[]; identifyAt?: Date | null; slideMode?: string; slideFit?: string; slides?: SlideLean[] };
const out = (s: Lean | null) => ({
  name: s?.name || "",
  mode: s?.mode === "auto" ? "auto" : "manual",
  tabs: (s?.tabs || []).map((t) => ({ categoryKey: t.categoryKey, seconds: t.seconds })),
  // Hình nền trình chiếu: chỉ gửi những hình đang bật, đúng thứ tự
  slideMode: s?.slideMode === "mix" || s?.slideMode === "only" ? s.slideMode : "off",
  slideFit: s?.slideFit === "cover" ? "cover" : "contain",
  slides: (s?.slides || []).filter((x) => x.active !== false).map((x) => ({ url: x.url, type: x.type === "video" ? "video" : "image", seconds: x.seconds || 10 })),
  identifyAt: s?.identifyAt ? new Date(s.identifyAt).getTime() : 0,
  serverNow: Date.now(),
});

// POST { deviceId, info? } — TV báo "tôi đang mở" (mỗi ~15 giây) và nhận về cấu hình của chính nó.
// Lần đầu thấy mã thiết bị mới thì tự tạo màn hình (chưa đặt tên) để quản trị viên thấy trong trang quản trị.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const deviceId = String(body?.deviceId || "").trim().toLowerCase();
  if (!ID_RE.test(deviceId)) return Response.json({ error: "Mã thiết bị không hợp lệ." }, { status: 400, headers: HEADERS });
  const info = String(body?.info || "").replace(/[^0-9x]/g, "").slice(0, 20);

  await connectDB();
  const now = new Date();
  let s = await BulletinScreen.findOneAndUpdate({ deviceId }, { $set: { lastSeenAt: now, info } }, { returnDocument: "after" }).lean<Lean>();
  if (!s) {
    if ((await BulletinScreen.estimatedDocumentCount()) >= MAX_SCREENS) return Response.json(out(null), { headers: HEADERS });
    try {
      await BulletinScreen.create({ deviceId, info, lastSeenAt: now });
    } catch {
      /* hai request cùng tạo một lúc: bản còn lại đã tạo xong, đọc lại bên dưới */
    }
    s = await BulletinScreen.findOne({ deviceId }).lean<Lean>();
  }
  return Response.json(out(s), { headers: HEADERS });
}