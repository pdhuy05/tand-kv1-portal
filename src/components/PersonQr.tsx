"use client";
import { useMemo } from "react";
import qrcode from "@/lib/vendor/qrcode-generator";
import type { Person } from "@/lib/boards";

/** Ký tự đặc biệt của vCard phải được thoát, nếu không danh bạ sẽ đọc sai. */
const esc = (s = "") => s.trim().replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");

/** Ô Zalo/website: nhập số điện thoại → link Zalo; thiếu "https://" → tự thêm. */
const web = (s = "") => {
  const v = s.trim();
  if (!v) return "";
  if (/^\+?[\d\s.-]{8,}$/.test(v)) return `https://zalo.me/${v.replace(/\D/g, "")}`;
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
};

/** Thông tin liên hệ dạng vCard: quét là điện thoại hỏi lưu vào danh bạ. Chưa nhập gì thì trả về "". */
export function contactCard(p: Person) {
  const fields = [["TEL;TYPE=CELL", p.phone], ["EMAIL", p.email], ["ADR", p.address], ["URL", web(p.link)]]
    .filter(([, v]) => v?.trim());
  if (!fields.length) return "";
  return [
    "BEGIN:VCARD", "VERSION:3.0",
    `N:;${esc(p.name)};;;`, `FN:${esc(p.name)}`, "TITLE:Hòa giải viên",
    ...fields.map(([k, v]) => (k === "ADR" ? `ADR:;;${esc(v)};;;;` : k === "URL" ? `URL:${v}` : `${k}:${esc(v)}`)),
    "END:VCARD",
  ].join("\r\n");
}

export default function PersonQr({ value, label }: { value: string; label: string }) {
  const svg = useMemo(() => {
    // Mã hóa UTF-8 để tên tiếng Việt có dấu không bị lỗi phông
    const lib = qrcode as unknown as { stringToBytes: unknown; stringToBytesFuncs: Record<string, unknown> };
    lib.stringToBytes = lib.stringToBytesFuncs["UTF-8"];
    try {
      const q = qrcode(0, "L");
      q.addData(value);
      q.make();
      const n = q.getModuleCount();
      let d = "";
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
      return { n, d };
    } catch {
      return null; // nội dung quá dài so với sức chứa của mã QR
    }
  }, [value]);
  if (!svg) return <span className="text-center text-xs text-red-700">Thông tin quá dài</span>;
  return (
    <svg viewBox={`-2 -2 ${svg.n + 4} ${svg.n + 4}`} className="h-full w-full bg-white" shapeRendering="crispEdges" role="img" aria-label={label}>
      <path d={svg.d} fill="#14213d" />
    </svg>
  );
}