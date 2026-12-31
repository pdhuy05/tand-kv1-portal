import { connectDB } from "@/lib/db";
import RateLimit from "@/models/RateLimit";

export type Limit = { ok: boolean; retryAfter: number };

/**
 * Tối đa `max` lần / `windowMs` cho mỗi khóa (vd `post:1.2.3.4`). Đếm trong MongoDB, nguyên tử
 * (hai yêu cầu cùng lúc không đếm trượt). Hết cửa sổ thì tự đếm lại từ 1.
 * Nếu MongoDB trục trặc thì CHO QUA (không để giới hạn làm sập chức năng công khai); các thao tác quản trị có kiểm tra riêng.
 */
export async function rateLimit(key: string, max: number, windowMs: number): Promise<Limit> {
  try {
    await connectDB();
    const now = new Date();
    const fresh = new Date(now.getTime() + windowMs);
    const alive = { $gt: ["$expiresAt", now] };
    const pipeline = [
      {
        $set: {
          count: { $cond: [alive, { $add: [{ $ifNull: ["$count", 0] }, 1] }, 1] },
          expiresAt: { $cond: [alive, "$expiresAt", fresh] },
        },
      },
    ];
    const run = () =>
      // Dùng driver trực tiếp vì cần "update pipeline" (cập nhật có điều kiện trong một bước)
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (RateLimit.collection as any).findOneAndUpdate({ key }, pipeline, { upsert: true, returnDocument: "after" });
    let r;
    try {
      r = await run();
    } catch (e) {
      if ((e as { code?: number }).code !== 11000) throw e;
      r = await run(); // hai yêu cầu cùng tạo bản ghi đầu tiên: thử lại một lần
    }
    const doc = r && typeof r === "object" && "value" in r ? r.value : r; // driver cũ trả {value}, driver mới trả thẳng tài liệu
    const count = Number(doc?.count) || 1;
    const retryAfter = Math.max(1, Math.ceil((new Date(doc?.expiresAt || fresh).getTime() - now.getTime()) / 1000));
    return { ok: count <= max, retryAfter };
  } catch {
    return { ok: true, retryAfter: 0 };
  }
}

export const tooMany = (retryAfter: number, msg = "Bạn thao tác quá nhanh. Vui lòng thử lại sau ít phút.") =>
  Response.json({ error: msg }, { status: 429, headers: { "Retry-After": String(retryAfter) } });