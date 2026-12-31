/** Tách và đọc các câu trong config/gioi-thieu.ts thành dữ liệu để vẽ. Không tách được thì giữ nguyên cả câu. */

/** "Giấy tờ tùy thân: CCCD… (bản sao)" → tiêu đề đậm + chú thích mờ. Không tách được thì giữ nguyên cả câu. */
export function splitDoc(t: string): { title: string; detail: string } {
  const c = t.indexOf(":");
  if (c > 0 && c < 48) return { title: t.slice(0, c).trim(), detail: t.slice(c + 1).trim() };
  const m = t.match(/^(.*?)\s*\((.+)\)\s*$/);
  if (m) return { title: m[1].trim(), detail: m[2].trim() };
  return { title: t, detail: "" };
}

export type Note =
  | { kind: "copy"; label: string; value: string }
  | { kind: "stop"; lead: string; old: string; rest: string }
  | { kind: "info"; text: string };

/** Lưu ý dạng "Ghi đúng …: “…”" → ô chép nhanh; "Không dùng …: A (…)" → cảnh báo gạch tên cũ; còn lại hiện nguyên văn. */
export function parseNote(t: string): Note {
  const c = t.match(/^Ghi đúng\s+([^:]+):\s*[“"]([^”"]+)[”"]/);
  if (c) return { kind: "copy", label: c[1].trim().replace(/^./, (x) => x.toUpperCase()), value: c[2].trim() };
  const s = t.match(/^(Không dùng[^:]*:)\s*(.+?)\s*(\(.+\))?\s*$/);
  if (s) return { kind: "stop", lead: s[1], old: s[2], rest: s[3] ?? "" };
  return { kind: "info", text: t };
}