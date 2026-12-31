/* eslint-disable @typescript-eslint/no-explicit-any */
import { promises as fs, createWriteStream } from "fs";
import path from "path";
import crypto from "crypto";
import { execFile } from "child_process";
import { promisify } from "util";
import { Readable, Transform } from "stream";
import { pipeline } from "stream/promises";

const run = promisify(execFile);

/** Tệp tạm của Trợ lý AI. NẰM NGOÀI thư mục public nên không ai tải trực tiếp được. Tự dọn sau 24 giờ. */
export const TMP_DIR = path.join(process.cwd(), ".ai-tmp");
const MB = 1024 * 1024;

export type Kind = "image" | "pdf" | "video" | "xlsx" | "text";
export type Att = { id: string; name: string; ext: string; kind: Kind; size: number; owner: string; at: number };

const EXT_KIND: Record<string, Kind> = {
  ".jpg": "image", ".jpeg": "image", ".png": "image", ".webp": "image", ".gif": "image",
  ".pdf": "pdf",
  ".mp4": "video", ".m4v": "video", ".mov": "video", ".webm": "video",
  ".xlsx": "xlsx",
  ".txt": "text", ".csv": "text", ".md": "text",
};
const LIMIT: Record<Kind, number> = { image: 15 * MB, pdf: 30 * MB, video: 150 * MB, xlsx: 10 * MB, text: 1 * MB };
const IMG_MIME: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };

export const kindOf = (name: string): Kind | null => EXT_KIND[path.extname(name).toLowerCase()] ?? null;
export const ACCEPT_HELP = "ảnh (jpg/png/webp/gif), PDF, video (mp4/mov/webm), Excel (.xlsx) hoặc văn bản (.txt/.csv)";

/** Ghi luồng tải lên xuống đĩa (không nạp cả tệp vào RAM). Trả về thông tin tệp tạm. */
export async function saveUpload(stream: ReadableStream, rawName: string, owner: string): Promise<Att> {
  const name = path.basename(rawName.replace(/\\/g, "/")).slice(0, 160);
  const ext = path.extname(name).toLowerCase();
  const kind = EXT_KIND[ext];
  if (!kind) throw new Error(`"${name}": AI chỉ nhận ${ACCEPT_HELP}.`);
  await fs.mkdir(TMP_DIR, { recursive: true });
  const id = crypto.randomBytes(8).toString("hex");
  const file = path.join(TMP_DIR, `${id}${ext}`);
  let size = 0;
  const counter = new Transform({
    transform(chunk, _e, cb) {
      size += chunk.length;
      if (size > LIMIT[kind]) return cb(new Error("TOO_BIG"));
      cb(null, chunk);
    },
  });
  try {
    await pipeline(Readable.fromWeb(stream as never), counter, createWriteStream(file));
    if (size === 0) throw new Error("EMPTY");
  } catch (e) {
    await fs.unlink(file).catch(() => {});
    const m = (e as Error).message;
    if (m === "TOO_BIG") throw new Error(`"${name}" vượt quá ${Math.round(LIMIT[kind] / MB)}MB.`);
    if (m === "EMPTY") throw new Error(`"${name}" là tệp rỗng.`);
    throw new Error(`Tải "${name}" bị gián đoạn, hãy thử lại.`);
  }
  const att: Att = { id, name, ext, kind, size, owner, at: Date.now() };
  await fs.writeFile(path.join(TMP_DIR, `${id}.json`), JSON.stringify(att));
  sweepOld().catch(() => {});
  return att;
}

/** Lấy tệp tạm theo id. Chỉ chủ của tệp (cùng tên quản trị) mới đọc được. */
export async function loadAtt(id: string, owner: string): Promise<{ att: Att; file: string } | null> {
  if (!/^[a-f0-9]{16}$/.test(id)) return null;
  try {
    const att = JSON.parse(await fs.readFile(path.join(TMP_DIR, `${id}.json`), "utf8")) as Att;
    if (att.owner !== owner) return null;
    const file = path.join(TMP_DIR, `${id}${att.ext}`);
    await fs.access(file);
    return { att, file };
  } catch {
    return null;
  }
}

export async function readAttBuffer(id: string, owner: string): Promise<{ att: Att; buf: Buffer } | null> {
  const a = await loadAtt(id, owner);
  return a ? { att: a.att, buf: await fs.readFile(a.file) } : null;
}

/** Trả về Blob đọc thẳng từ đĩa (không nạp hết vào RAM nếu Node >= 20). */
export async function attBlob(file: string): Promise<Blob> {
  const open = ((await import("fs")) as any).openAsBlob as ((p: string) => Promise<Blob>) | undefined;
  return open ? open(file) : new Blob([await fs.readFile(file)]);
}

export async function sweepOld() {
  const names = await fs.readdir(TMP_DIR).catch(() => [] as string[]);
  const cutoff = Date.now() - 24 * 3600_000;
  for (const n of names) {
    const p = path.join(TMP_DIR, n);
    const st = await fs.stat(p).catch(() => null);
    if (st && st.mtimeMs < cutoff) await fs.rm(p, { recursive: true, force: true }).catch(() => {});
  }
}

/* ------------------------------------------------------------------ */
/*  Chuyển tệp thành "khối nội dung" gửi cho mô hình AI                 */
/* ------------------------------------------------------------------ */
async function imageBlock(buf: Buffer, ext: string): Promise<any> {
  let data = buf;
  let media = IMG_MIME[ext] || "image/jpeg";
  try {
    const sharp = (await import("sharp")).default;
    const img = sharp(buf, { failOn: "none" }).rotate();
    const meta = await img.metadata();
    if ((meta.width || 0) > 1568 || (meta.height || 0) > 1568 || buf.length > 4.5 * MB) {
      data = await img.resize({ width: 1568, height: 1568, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
      media = "image/jpeg";
    }
  } catch {
    if (buf.length > 4.8 * MB) throw new Error("Ảnh lớn hơn 5MB mà máy chủ chưa cài thư viện sharp để thu nhỏ (chạy: npm i sharp).");
  }
  return { type: "image", source: { type: "base64", media_type: media, data: data.toString("base64") } };
}

async function videoFrames(att: Att, file: string): Promise<{ blocks: any[]; note: string }> {
  const ffmpeg = process.env.FFMPEG_PATH || "ffmpeg";
  const ffprobe = process.env.FFPROBE_PATH || "ffprobe";
  let duration = 0;
  try {
    const { stdout } = await run(ffprobe, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { timeout: 30_000, windowsHide: true });
    duration = Number(String(stdout).trim()) || 0;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") {
      return { blocks: [], note: `Video "${att.name}": máy chủ chưa cài ffmpeg nên AI chưa xem được video. Hãy cài ffmpeg (xem hướng dẫn) hoặc gửi vài ảnh chụp màn hình.` };
    }
  }
  const n = duration > 0 ? Math.min(8, Math.max(2, Math.ceil(duration / 5))) : 6;
  const fps = duration > 0 ? (n / duration).toFixed(5) : "0.2";
  const dir = path.join(TMP_DIR, `${att.id}-frames`);
  await fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  await fs.mkdir(dir, { recursive: true });
  try {
    await run(ffmpeg, ["-v", "error", "-y", "-i", file, "-vf", `fps=${fps},scale='min(1280,iw)':-2`, "-frames:v", String(n), "-q:v", "4", path.join(dir, "f%02d.jpg")], {
      timeout: 120_000,
      windowsHide: true,
    });
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return { blocks: [], note: `Video "${att.name}": máy chủ chưa cài ffmpeg nên AI chưa xem được video.` };
    return { blocks: [], note: `Video "${att.name}": không tách được khung hình (tệp hỏng hoặc định dạng lạ).` };
  }
  const names = (await fs.readdir(dir)).filter((f) => f.endsWith(".jpg")).sort();
  const blocks: any[] = [];
  for (const f of names) {
    blocks.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: (await fs.readFile(path.join(dir, f))).toString("base64") } });
  }
  const secs = duration > 0 ? `${Math.round(duration)} giây` : "không rõ độ dài";
  return {
    blocks,
    note: `Video "${att.name}" (${secs}) đã được tách thành ${blocks.length} khung hình, theo thứ tự thời gian, ngay sau dòng này. Chỉ có hình, KHÔNG có tiếng/lời thoại: đừng suy đoán lời nói trong video.`,
  };
}

/** Với mỗi tệp đính kèm: dòng giới thiệu (có attachmentId để gọi công cụ) + các khối nội dung mô hình đọc được. */
export async function toModelContent(att: Att, file: string): Promise<any[]> {
  const head = `[Tệp đính kèm "${att.name}" · loại ${att.kind} · attachmentId=${att.id}]`;
  try {
    if (att.kind === "image") return [{ type: "text", text: head }, await imageBlock(await fs.readFile(file), att.ext)];
    if (att.kind === "pdf") {
      if (att.size > 25 * MB) return [{ type: "text", text: `${head}\nPDF quá lớn để AI đọc (tối đa 25MB). Chỉ có thể đính kèm nguyên tệp.` }];
      const data = (await fs.readFile(file)).toString("base64");
      return [{ type: "text", text: head }, { type: "document", source: { type: "base64", media_type: "application/pdf", data } }];
    }
    if (att.kind === "video") {
      const v = await videoFrames(att, file);
      return [{ type: "text", text: `${head}\n${v.note}` }, ...v.blocks];
    }
    if (att.kind === "xlsx") {
      return [{ type: "text", text: `${head}\nĐây là file Excel. Nếu là lịch xét xử: gọi preview_hearing_import (xem thử) rồi import_hearings_from_attachment. Nội dung file chưa được đưa vào cuộc trò chuyện.` }];
    }
    const text = (await fs.readFile(file, "utf8")).slice(0, 20000);
    return [{ type: "text", text: `${head}\n<noi_dung_tep>\n${text}\n</noi_dung_tep>` }];
  } catch (e) {
    return [{ type: "text", text: `${head}\nKhông đọc được tệp này: ${(e as Error).message}` }];
  }
}