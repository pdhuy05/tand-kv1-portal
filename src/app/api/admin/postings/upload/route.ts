import { NextRequest } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { authorize } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "postings");
const MAX_BYTES = 15 * 1024 * 1024; // 15MB

const EXT_TYPE: Record<string, "pdf" | "image" | "doc"> = {
  ".pdf": "pdf",
  ".png": "image",
  ".jpg": "image",
  ".jpeg": "image",
  ".webp": "image",
  ".gif": "image",
  ".doc": "doc",
  ".docx": "doc",
  ".xls": "doc",
  ".xlsx": "doc",
};

// POST: tải lên 1 file đính kèm cho bài niêm yết. multipart/form-data, field "file".
// Trả về { url, fileType, originalName } — lưu url vào Posting.fileUrl, fileType vào Posting.fileType.
export async function POST(req: NextRequest) {
  const who = await authorize(req);
  if (!who.ok) return who.res;

  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!file || !(file instanceof File)) {
    return Response.json({ error: "Thiếu file để tải lên." }, { status: 400 });
  }
  if (file.size > MAX_BYTES) {
    return Response.json({ error: "File vượt quá 15MB." }, { status: 413 });
  }

  const ext = path.extname(file.name || "").toLowerCase();
  const fileType = EXT_TYPE[ext];
  if (!fileType) {
    return Response.json(
      { error: "Chỉ nhận PDF, ảnh (jpg/png/webp/gif) hoặc Word/Excel (doc/docx/xls/xlsx)." },
      { status: 400 },
    );
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const name = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(UPLOAD_DIR, name), buffer);

  return Response.json(
    { url: `/uploads/postings/${name}`, fileType, originalName: file.name },
    { status: 201 },
  );
}