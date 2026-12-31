import { useEffect, useState } from "react";
import { legacyUrl } from "./media";

/* ------------------------------------------------------------------ */
/*  Bộ nhớ đệm trên chính chiếc TV cho trang /ban-tin                    */
/*                                                                      */
/*  Vì sao không dùng Service Worker / Cache API: hai thứ đó chỉ chạy trên HTTPS hoặc localhost, còn TV mở trang bằng      */
/*  địa chỉ mạng LAN dạng http://192.168.x.x nên bị trình duyệt chặn. IndexedDB và localStorage thì chạy được trên http.    */
/*                                                                      */
/*  Cách làm:                                                           */
/*   1. Mở trang lần đầu: vẫn tải từ mạng như thường, đồng thời tải ngầm (từng tệp, có hàng đợi) toàn bộ ảnh/video/PDF của    */
/*      các tab TV này hiển thị rồi lưu vào IndexedDB.                    */
/*   2. Lần sau: tệp nào đã lưu thì lấy thẳng từ đĩa của TV (blob:), không đụng tới mạng — kể cả khi mạng chập chờn hoặc rớt.   */
/*   3. Tệp không còn dùng trong bản tin nữa thì tự dọn đi để không đầy bộ nhớ.                          */
/*   4. PDF: lưu luôn các trang đã vẽ sẵn (ảnh), lần sau khỏi tải và khỏi vẽ lại.                          */
/* ------------------------------------------------------------------ */

const DB_NAME = "bt-media";
const STORE = "files";
const MAX_FILE_BYTES = 300 * 1024 * 1024; // tệp lớn hơn mức này thì không lưu (vẫn phát qua mạng như thường)
const PDF_PREFIX = "pdfr:";

type Rec = {
  key: string;
  blob?: Blob; // tệp gốc (ảnh / video / PDF)
  pages?: { blob: Blob; w: number; h: number }[]; // PDF đã vẽ sẵn thành ảnh từng trang
  total?: number;
  size: number;
  at: number;
};

let dbP: Promise<IDBDatabase | null> | null = null;
const openDb = (): Promise<IDBDatabase | null> => {
  if (!dbP) {
    dbP = new Promise((res) => {
      try {
        if (typeof indexedDB === "undefined") return res(null);
        const rq = indexedDB.open(DB_NAME, 1);
        rq.onupgradeneeded = () => { rq.result.createObjectStore(STORE, { keyPath: "key" }); };
        rq.onsuccess = () => res(rq.result);
        rq.onerror = () => res(null);
        rq.onblocked = () => res(null);
      } catch {
        res(null);
      }
    });
  }
  return dbP;
};

/** Mọi thao tác IndexedDB đều "nuốt lỗi": private mode, hết dung lượng, trình duyệt cũ... thì coi như không có bộ nhớ đệm, trang vẫn chạy bằng mạng. */
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  const db = await openDb();
  if (!db) return undefined;
  return new Promise<T | undefined>((res) => {
    try {
      const rq = fn(db.transaction(STORE, mode).objectStore(STORE));
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => res(undefined);
    } catch {
      res(undefined);
    }
  });
}
const dbGet = (key: string) => run<Rec | undefined>("readonly", (s) => s.get(key) as IDBRequest<Rec | undefined>);
const dbPut = (rec: Rec) => run<IDBValidKey>("readwrite", (s) => s.put(rec));
const dbDelete = (key: string) => run<undefined>("readwrite", (s) => s.delete(key));
const dbKeys = () => run<IDBValidKey[]>("readonly", (s) => s.getAllKeys());

/** Chỉ lưu tệp cùng máy chủ (/api/media?f=..., /uploads/...). Link ảnh ngoài (https://...) bị chặn đọc chéo nguồn nên để trình duyệt tự xử lý. */
const cacheable = (u: string) => u.startsWith("/");

/** địa chỉ → địa chỉ thực dùng để hiển thị (blob: nếu đã có bản lưu). Giữ trong bộ nhớ để lần mở lại ô card hiện ngay, không nhấp nháy. */
const resolved = new Map<string, string>();

async function localUrl(url: string): Promise<string | null> {
  const hit = resolved.get(url);
  if (hit) return hit;
  const rec = await dbGet(url);
  if (rec?.blob) {
    const o = URL.createObjectURL(rec.blob);
    resolved.set(url, o);
    return o;
  }
  return null;
}

/**
 * Địa chỉ để đặt vào <img>/<video>: bản đã lưu trên TV nếu có, không thì địa chỉ mạng.
 * Trả về null trong khoảnh khắc đầu (vài mili-giây) khi còn đang tra bộ nhớ — chỗ nào gọi thì không vẽ gì cho tới khi có giá trị.
 */
export function useLocalSrc(url: string): string | null {
  const [src, setSrc] = useState<string | null>(() => (!url || !cacheable(url) ? url : resolved.get(url) ?? null));
  useEffect(() => {
    if (!url || !cacheable(url)) { setSrc(url); return; }
    const hit = resolved.get(url);
    if (hit) { setSrc(hit); return; }
    let dead = false;
    localUrl(url).then((u) => { if (!dead) setSrc(u ?? url); });
    return () => { dead = true; };
  }, [url]);
  return src;
}

/** Tệp gốc đã lưu (dùng cho PDF: đọc từ máy thay vì tải lại) */
export async function loadLocalBlob(url: string): Promise<Blob | null> {
  if (!cacheable(url)) return null;
  return (await dbGet(url))?.blob ?? null;
}

/* ---------- Tải ngầm vào bộ nhớ ---------- */
const queued = new Set<string>();
const pending: string[] = [];
let active = 0;
const WORKERS = 2;

async function fetchOne(url: string) {
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return;
    const have = await dbGet(url);
    if (have?.blob) return;
    let r = await fetch(url, { cache: "force-cache" });
    if (!r.ok) { const old = legacyUrl(url); if (old !== url) r = await fetch(old, { cache: "force-cache" }); } // /api/media chưa có → thử đường dẫn cũ
    if (!r.ok || (r.headers.get("content-type") || "").startsWith("text/html")) return; // trang lỗi HTML không bao giờ được lưu thay cho ảnh/video
    const blob = await r.blob();
    if (!blob.size || blob.size > MAX_FILE_BYTES) return;
    await dbPut({ key: url, blob, size: blob.size, at: Date.now() });
  } catch {
    /* mạng yếu/đứt: bỏ qua, lần làm mới sau (mỗi phút) sẽ thử lại */
  }
}
function pump() {
  while (active < WORKERS && pending.length) {
    const u = pending.shift()!;
    active++;
    fetchOne(u).finally(() => { active--; queued.delete(u); pump(); });
  }
}
/** Xếp hàng tải ngầm các tệp (theo thứ tự đưa vào). Tệp đã lưu hoặc đang chờ thì bỏ qua. */
export function prefetchMedia(urls: string[]) {
  if (typeof window === "undefined") return;
  for (const u of urls) {
    if (!u || !cacheable(u) || queued.has(u)) continue;
    queued.add(u);
    pending.push(u);
  }
  pump();
}

/** Xóa các bản đã lưu mà bản tin không còn dùng nữa */
export async function purgeLocalMedia(keep: Set<string>) {
  const keys = await dbKeys();
  if (!keys) return;
  for (const k of keys) {
    const s = String(k);
    const base = s.startsWith(PDF_PREFIX) ? s.slice(PDF_PREFIX.length) : s;
    if (!keep.has(base)) {
      await dbDelete(s);
      const o = resolved.get(base);
      if (o && o.startsWith("blob:")) { URL.revokeObjectURL(o); resolved.delete(base); }
    }
  }
}

/** Xin trình duyệt đừng tự xóa dữ liệu đã lưu khi thiếu chỗ */
export function requestPersist() {
  try { navigator.storage?.persist?.(); } catch { /* không hỗ trợ thì thôi */ }
}

/* ---------- PDF đã vẽ sẵn ---------- */
export type SavedPdf = { total: number; pages: { blob: Blob; w: number; h: number }[] };
export async function loadSavedPdf(url: string): Promise<SavedPdf | null> {
  if (!cacheable(url)) return null;
  const rec = await dbGet(PDF_PREFIX + url);
  return rec?.pages?.length ? { total: rec.total ?? rec.pages.length, pages: rec.pages } : null;
}
export async function savePdf(url: string, d: SavedPdf) {
  if (!cacheable(url) || !d.pages.length) return;
  await dbPut({ key: PDF_PREFIX + url, pages: d.pages, total: d.total, size: d.pages.reduce((s, p) => s + p.blob.size, 0), at: Date.now() });
}

/* ---------- Bản chụp dữ liệu (JSON nhỏ) trong localStorage: mở trang là có nội dung ngay, khỏi chờ mạng ---------- */
export function readSnap<T>(key: string): T | null {
  try {
    const s = localStorage.getItem(key);
    return s ? (JSON.parse(s) as T) : null;
  } catch {
    return null;
  }
}
export function writeSnap(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* đầy bộ nhớ / bị chặn: bỏ qua */ }
}