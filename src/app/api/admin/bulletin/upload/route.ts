import { NextRequest } from "next/server";
import { createWriteStream, promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { Readable, Transform } from "stream";
import { pipeline } from "stream/promises";
import { authorize } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "bulletin");
const MAX_BYTES = 15 * 1024 * 1024; // 15MB / tệp (ảnh, PDF, Word, Excel)
const MAX_VIDEO_BYTES = 150 * 1024 * 1024; // video được phép lớn hơn
const EXT_TYPE: Record<string, "pdf" | "image" | "doc" | "video"> = {
  ".pdf": "pdf",
  ".jpg": "image", ".jpeg": "image", ".png": "image", ".webp": "image", ".gif": "image",
  ".doc": "doc", ".docx": "doc", ".xls": "doc", ".xlsx": "doc",
  ".mp4": "video", ".m4v": "video", ".webm": "video", ".mov": "video",
};
const mb = (n: number) => `${Math.round(n / 1024 / 1024)}MB`;
const fail = (error: string, status: number) => Response.json({ error }, { status });

/**
 * Tải 1 tệp lên (ảnh, PDF, Word, Excel, video MP4/WebM/MOV). Trả về { url, originalName, fileType }.
 *
 * Cách gửi chính (trang quản trị dùng): thân yêu cầu là CHÍNH TỆP (application/octet-stream), tên tệp ở tiêu đề X-File-Name (đã encodeURIComponent).
 *   → máy chủ ghi thẳng từng khúc xuống đĩa, không nạp cả tệp vào bộ nhớ, không phải bóc tách multipart. Video 150MB cũng chỉ tốn vài MB RAM
 *   và xong ngay khi byte cuối tới nơi (trước đây req.formData() nạp + sao chép cả video vài lần trong RAM nên video lớn rất lâu, thậm chí treo).
 * Cách cũ vẫn dùng được: multipart/form-data với trường "file" (cho tệp nhỏ / công cụ khác).
 */
export async function POST(req: NextRequest) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  const ctype = (req.headers.get("content-type") || "").toLowerCase();
  return ctype.startsWith("multipart/form-data") ? uploadMultipart(req) : uploadStream(req);
}

async function uploadStream(req: NextRequest) {
  let originalName = "";
  try { originalName = decodeURIComponent(req.headers.get("x-file-name") || ""); } catch { originalName = req.headers.get("x-file-name") || ""; }
  originalName = path.basename(originalName.replace(/\\/g, "/")).slice(0, 200);
  if (!originalName || !req.body) return fail("Thiếu tệp để tải lên.", 400);

  const ext = path.extname(originalName).toLowerCase();
  const fileType = EXT_TYPE[ext];
  if (!fileType) return fail(`"${originalName}": chỉ nhận PDF, ảnh (jpg/png/webp/gif), video (mp4/webm/mov) hoặc Word/Excel.`, 400);
  const limit = fileType === "video" ? MAX_VIDEO_BYTES : MAX_BYTES;
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > limit) return fail(`"${originalName}" vượt quá ${mb(limit)}.`, 413);

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  const finalPath = path.join(UPLOAD_DIR, name);
  const tmpPath = `${finalPath}.part`; // ghi vào tệp tạm, xong mới đổi tên: TV không bao giờ đọc phải tệp còn dở

  let size = 0;
  const counter = new Transform({
    transform(chunk, _enc, cb) {
      size += chunk.length;
      if (size > limit) return cb(new Error("TOO_BIG"));
      cb(null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(req.body as never), counter, createWriteStream(tmpPath));
    if (size === 0) throw new Error("EMPTY");
    await fs.rename(tmpPath, finalPath);
  } catch (e) {
    await fs.unlink(tmpPath).catch(() => {});
    const m = (e as Error).message;
    if (m === "TOO_BIG") return fail(`"${originalName}" vượt quá ${mb(limit)}.`, 413);
    if (m === "EMPTY") return fail(`"${originalName}" là tệp rỗng.`, 400);
    return fail(`Tải "${originalName}" bị gián đoạn, hãy thử lại.`, 500);
  }
  return Response.json({ url: `/uploads/bulletin/${name}`, originalName, fileType }, { status: 201 });
}

async function uploadMultipart(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || !(file instanceof File)) return fail("Thiếu tệp để tải lên.", 400);
  const ext = path.extname(file.name || "").toLowerCase();
  const fileType = EXT_TYPE[ext];
  if (!fileType) return fail(`"${file.name}": chỉ nhận PDF, ảnh (jpg/png/webp/gif), video (mp4/webm/mov) hoặc Word/Excel.`, 400);
  const limit = fileType === "video" ? MAX_VIDEO_BYTES : MAX_BYTES;
  if (file.size > limit) return fail(`"${file.name}" vượt quá ${mb(limit)}.`, 413);

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  await fs.writeFile(path.join(UPLOAD_DIR, name), Buffer.from(await file.arrayBuffer()));
  return Response.json({ url: `/uploads/bulletin/${name}`, originalName: file.name, fileType }, { status: 201 });
}