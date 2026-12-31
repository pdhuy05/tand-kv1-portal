import { promises as fs } from "fs";
import path from "path";
import mongoose from "mongoose";

/**
 * Xóa tệp trong public/uploads khi KHÔNG CÒN nơi nào dùng tới.
 * Cách dùng: lấy bản ghi CŨ trước khi xóa/sửa, thực hiện xóa/sửa xong rồi gọi  await removeUnusedUploads(banGhiCu)
 * Một tệp có thể được dùng ở nhiều nơi (vd cùng một ảnh trong 2 card), nên luôn kiểm tra trước khi xóa.
 */

// Chỉ đụng tới tệp do hệ thống đặt tên (thời gian-mã ngẫu nhiên.đuôi), không bao giờ xóa tệp khác.
const REF_RE = /(?:\/uploads\/(bulletin|postings)\/|\/api\/media\?f=)(\d{13}-[0-9a-f]{12}\.[A-Za-z0-9]+)/g;

// Lịch sử/nhật ký chỉ nhắc lại đường dẫn, không tính là đang dùng tệp.
const IGNORE = new Set(["auditlogs", "aiconversations", "adminsessions", "adminotps", "ratelimits", "hearings", "importbatches"]);

/** Tên các tệp tải lên được nhắc tới trong một giá trị bất kỳ, dạng "bulletin/ten-tep.pdf". */
export function uploadNames(value: unknown): Set<string> {
  const out = new Set<string>();
  for (const m of (JSON.stringify(value) || "").matchAll(REF_RE)) out.add(`${m[1] || "bulletin"}/${m[2]}`);
  return out;
}

/** Bỏ khỏi `names` những tệp vẫn còn được dùng trong cơ sở dữ liệu. */
async function keepOnlyUnused(names: Set<string>) {
  const db = mongoose.connection.db;
  if (!db) throw new Error("Chưa kết nối cơ sở dữ liệu");
  for (const { name } of await db.listCollections({}, { nameOnly: true }).toArray()) {
    if (IGNORE.has(name) || name.startsWith("system.")) continue;
    const filter = name === "aiactions" ? { status: "draft" } : {};
    for await (const doc of db.collection(name).find(filter)) {
      for (const n of uploadNames(doc)) names.delete(n);
      if (!names.size) return;
    }
  }
}

/** Không bao giờ ném lỗi: dọn tệp hỏng thì thao tác xóa bài/card vẫn thành công. */
export async function removeUnusedUploads(old: unknown): Promise<void> {
  try {
    const names = uploadNames(old);
    if (!names.size) return;
    await keepOnlyUnused(names);
    for (const n of names) {
      await fs.unlink(path.join(process.cwd(), "public", "uploads", n)).catch((e: NodeJS.ErrnoException) => {
        if (e.code !== "ENOENT") console.error("[uploads] Không xóa được tệp", n, e.message);
      });
    }
  } catch (e) {
    console.error("[uploads] Lỗi khi dọn tệp:", (e as Error).message);
  }
}