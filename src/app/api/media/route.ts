import { NextRequest } from "next/server";
import { createReadStream, promises as fs } from "fs";
import path from "path";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Phát tệp đã tải lên của Bản tin: GET /api/media?f=<tên tệp>   (ĐẶT TẠI src/app/api/media/route.ts — đặt ở src/app/media thì địa chỉ thành /media và mọi ảnh/video bị 404)
//  - Cache-Control "immutable" 1 năm: tên tệp luôn duy nhất theo từng lần tải lên (thời gian + số ngẫu nhiên), không bao giờ bị ghi đè,
//    nên trình duyệt/TV lưu lại và các lần mở sau KHÔNG hỏi lại máy chủ — mạng yếu cũng hiện ngay.
//  - Hỗ trợ Range (206): video tua được, phát được ngay khi mới tải một phần; PDF lớn đọc từng khúc.
//  - ETag/If-None-Match (304) cho trường hợp trình duyệt vẫn muốn kiểm tra.
const DIR = path.join(process.cwd(), "public", "uploads", "bulletin");
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}$/;
const TYPES: Record<string, string> = {
  ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".mp4": "video/mp4", ".m4v": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime",
};

const notFound = () => new Response("Không tìm thấy tệp.", { status: 404, headers: { "Cache-Control": "no-store" } });

async function serve(req: NextRequest, headOnly: boolean): Promise<Response> {
  const f = req.nextUrl.searchParams.get("f") || "";
  if (!NAME_RE.test(f) || f.includes("..")) return notFound();
  const type = TYPES[path.extname(f).toLowerCase()];
  if (!type) return notFound();

  const file = path.join(DIR, f);
  const st = await fs.stat(file).catch(() => null);
  if (!st || !st.isFile()) return notFound();

  const etag = `"${st.size.toString(16)}-${Math.floor(st.mtimeMs).toString(16)}"`;
  const base: Record<string, string> = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    ETag: etag,
    "Last-Modified": st.mtime.toUTCString(),
  };
  if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: base });

  let start = 0;
  let end = st.size - 1;
  let status = 200;
  const h = { ...base };
  const range = req.headers.get("range");
  if (range && st.size > 0) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
    if (m && (m[1] || m[2])) {
      if (m[1] === "") {
        start = Math.max(0, st.size - Number(m[2])); // "bytes=-N": N byte cuối
      } else {
        start = Number(m[1]);
        if (m[2]) end = Math.min(end, Number(m[2]));
      }
      if (start > end || start >= st.size) return new Response(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${st.size}` } });
      status = 206;
      h["Content-Range"] = `bytes ${start}-${end}/${st.size}`;
    }
  }
  h["Content-Length"] = String(st.size === 0 ? 0 : end - start + 1);
  if (headOnly || st.size === 0) return new Response(null, { status, headers: h });

  return new Response(fileStream(file, start, end), { status, headers: h });
}

/** Đọc tệp thành ReadableStream, an toàn khi trình duyệt/TV ngắt giữa chừng (tua video, đổi tab, rớt mạng).
 *  Readable.toWeb() ở một số bản Node ném lỗi "Controller is already closed" không bắt được khi bị hủy → có thể làm sập tiến trình máy chủ. */
function fileStream(file: string, start: number, end: number): ReadableStream<Uint8Array> {
  const rs = createReadStream(file, { start, end, highWaterMark: 256 * 1024 });
  return new ReadableStream<Uint8Array>({
    start(ctrl) {
      rs.on("data", (chunk) => {
        try {
          ctrl.enqueue(new Uint8Array(chunk as Buffer));
          if ((ctrl.desiredSize ?? 1) <= 0) rs.pause();
        } catch { rs.destroy(); }
      });
      rs.on("end", () => { try { ctrl.close(); } catch { /* đã đóng */ } });
      rs.on("error", (e) => { try { ctrl.error(e); } catch { /* đã đóng */ } });
    },
    pull() { rs.resume(); },
    cancel() { rs.destroy(); },
  });
}

export const GET = (req: NextRequest) => serve(req, false);
export const HEAD = (req: NextRequest) => serve(req, true);