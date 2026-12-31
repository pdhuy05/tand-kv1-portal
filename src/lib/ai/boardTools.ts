/* eslint-disable @typescript-eslint/no-explicit-any */
/* Công cụ AI cho "Bảng thông tin": Hòa giải viên, Thông tin Tòa án, Biểu mẫu. */
import { connectDB } from "@/lib/db";
import InfoBoard from "@/models/InfoBoard";
import { BOARD_LABELS, DEFAULT_BOARDS, isBoard } from "@/lib/boards";
import { callApi, apiError } from "./internalApi";
import { uploadNames } from "@/lib/uploadCleanup";
import type { ReadTool, WriteTool } from "./tools";

const API = "/api/admin/bulletin/boards";
const KEYS = Object.keys(BOARD_LABELS);
const SETTINGS: Record<string, string> = { title: "Tiêu đề", theme: "Màu nền", seconds: "Số giây mỗi trang", since: "Ngày áp dụng", intro: "Lời giới thiệu", outro: "Lời kết", hours: "Giờ làm việc" };
/** Mỗi danh sách: trường dùng để nhận ra một mục, và các trường AI được sửa. */
const LISTS: Record<string, { noun: string; id: string; fields: string[] }> = {
  people: { noun: "hòa giải viên", id: "name", fields: ["honorific", "name", "role", "phone", "email", "address", "link"] },
  forms: { noun: "biểu mẫu", id: "title", fields: ["title", "note", "link"] },
  offices: { noun: "cơ sở", id: "label", fields: ["label", "address", "note", "mapQuery"] },
  areas: { noun: "nhóm thẩm quyền", id: "title", fields: ["title", "items"] },
};
const PRIVATE = ["phone", "email", "address"];
const FIELD_LABELS: Record<string, string> = { honorific: "Ông/Bà", name: "Họ tên", role: "Chức vụ/đơn vị", phone: "Điện thoại", email: "Email", address: "Địa chỉ", link: "Liên kết (mã QR)", title: "Tên", note: "Ghi chú", label: "Tên cơ sở", mapQuery: "Địa chỉ tìm bản đồ", items: "Danh sách địa bàn" };

/** Khi thêm mục mới mà còn thiếu thông tin: buộc AI hỏi lại người dùng một lần. */
function askMissing(input: any): string {
  if (input?.confirmedBlanks === true) return "";
  const out: string[] = [];
  for (const c of Array.isArray(input?.changes) ? input.changes : []) {
    const spec = LISTS[c?.list];
    if (!spec || c.op !== "add") continue;
    const miss = spec.fields.filter((k) => !String(c.data?.[k] ?? "").trim()).map((k) => FIELD_LABELS[k]);
    if (miss.length) out.push(`${spec.noun} "${c.data?.[spec.id] || "?"}" còn thiếu: ${miss.join(", ")}`);
  }
  return out.length ? `Chưa tạo đề xuất. ${out.join("; ")}. Hãy liệt kê các mục này để hỏi người dùng. Nếu họ đã trả lời là không có hoặc để trống, gọi lại với confirmedBlanks=true.` : "";
}
const norm = (s: unknown) => String(s ?? "").normalize("NFC").trim().toLowerCase();

async function load(key: string): Promise<any> {
  await connectDB();
  const doc = await InfoBoard.findOne({ key }).lean<{ data: any }>();
  return structuredClone({ ...DEFAULT_BOARDS[key], ...(doc?.data || {}) });
}

/** Áp các thay đổi lên bản sao của bảng; trả về bảng mới + các dòng hiển thị trên thẻ xác nhận. */
function patch(board: any, input: any) {
  const data = structuredClone(board);
  const rows: { label: string; before?: string; after?: string; uncertain?: boolean }[] = [];
  const unsure = new Set<string>(Array.isArray(input?.uncertain) ? input.uncertain.map(String) : []);
  let removes = false;

  for (const [k, v] of Object.entries(input?.settings || {})) {
    if (!SETTINGS[k]) continue;
    if (k === "theme" && !["blue", "yellow", "red"].includes(String(v))) return { error: "Màu nền chỉ nhận blue, yellow hoặc red." };
    const value = k === "seconds" ? Math.max(5, Number(v) || 15) : String(v).slice(0, 4000);
    rows.push({ label: SETTINGS[k], before: String(data[k] ?? "—"), after: String(value), uncertain: unsure.has(k) });
    data[k] = value;
  }

  for (const c of Array.isArray(input?.changes) ? input.changes : []) {
    const spec = LISTS[c?.list];
    if (!spec || !Array.isArray(data[c.list])) return { error: `Bảng này không có danh sách "${c?.list}".` };
    const list: any[] = data[c.list];
    const fields = Object.fromEntries(Object.entries(c.data || {}).filter(([k]) => spec.fields.includes(k)).map(([k, v]) => [k, String(v).trim().slice(0, 1000)]));

    if (c.op === "add") {
      if (!fields[spec.id]) return { error: `Thêm ${spec.noun} cần có trường "${spec.id}".` };
      if (list.some((x) => norm(x[spec.id]) === norm(fields[spec.id]))) return { error: `Đã có ${spec.noun} "${fields[spec.id]}". Nếu muốn sửa hãy dùng op "update".` };
      if (c.list === "people" && !fields.honorific) return { error: "Chưa biết là Ông hay Bà. Hãy hỏi người dùng, không tự đoán." };
      const blank = c.list === "people" ? { honorific: "", role: "", photo: "" } : c.list === "forms" ? { note: "", link: "" } : c.list === "offices" ? { address: "", photo: "" } : { items: "" };
      list.push({ ...blank, ...fields });
      for (const k of spec.fields) rows.push({ label: `Thêm ${spec.noun} · ${FIELD_LABELS[k]}`, after: fields[k] || "(để trống)", uncertain: !fields[k] || unsure.has(k) });
      continue;
    }

    const found = list.flatMap((x, i) => (norm(x[spec.id]) === norm(c.match) ? [i] : []));
    if (found.length !== 1) return { error: `${found.length ? "Có nhiều" : "Không tìm thấy"} ${spec.noun} "${c.match}". Dùng get_info_board để lấy đúng tên.` };
    const i = found[0];
    if (c.op === "remove") {
      removes = true;
      rows.push({ label: `Xóa ${spec.noun}`, before: String(list[i][spec.id]) });
      list.splice(i, 1);
    } else if (c.op === "update") {
      for (const [k, v] of Object.entries(fields)) {
        rows.push({ label: `${list[i][spec.id]}: ${k}`, before: String(list[i][k] ?? "—"), after: String(v), uncertain: unsure.has(k) });
        list[i][k] = v;
      }
    } else return { error: `op không hợp lệ: ${c.op}` };
  }
  return { data, rows, removes };
}

export const boardReads: ReadTool[] = [
  {
    kind: "read",
    def: {
      name: "get_info_board",
      description: "Đọc một bảng thông tin trên TV: hoa-giai-vien (danh sách hòa giải viên), thong-tin-toa-an (trụ sở, giờ làm việc, thẩm quyền), bieu-mau (biểu mẫu tố tụng và link mã QR). Luôn đọc trước khi sửa.",
      input_schema: { type: "object", properties: { key: { type: "string", enum: KEYS }, q: { type: "string", description: "Lọc hòa giải viên theo tên" } }, required: ["key"] },
    },
    async run(i) {
      if (!isBoard(String(i.key))) return { error: "Không có bảng này." };
      const b = await load(String(i.key));
      if (b.people) {
        const q = norm(i.q);
        // Không gửi số điện thoại, email, địa chỉ đang lưu cho dịch vụ AI: chỉ báo đã có hay chưa
        b.people = b.people.filter((p: any) => !q || norm(p.name).includes(q)).map((p: any) => ({
          honorific: p.honorific, name: p.name, role: p.role,
          daCo: [...PRIVATE, "link"].filter((k) => p[k]),
        }));
      }
      return b;
    },
  },
];

export const boardWrites: WriteTool[] = [
  {
    kind: "write",
    def: {
      name: "edit_info_board",
      description: "Đề xuất sửa một bảng thông tin: đổi tiêu đề/lời giới thiệu/giờ làm việc…, hoặc thêm, sửa, xóa hòa giải viên, biểu mẫu, cơ sở, nhóm thẩm quyền. Mã QR tự tạo từ phone/email/address/link, không cần ảnh QR. Không sửa được ảnh chân dung.",
      input_schema: {
        type: "object",
        properties: {
          key: { type: "string", enum: KEYS },
          settings: { type: "object", properties: Object.fromEntries(Object.keys(SETTINGS).map((k) => [k, { type: k === "seconds" ? "integer" : "string" }])) },
          changes: {
            type: "array",
            items: {
              type: "object",
              properties: {
                list: { type: "string", enum: Object.keys(LISTS) },
                op: { type: "string", enum: ["add", "update", "remove"] },
                match: { type: "string", description: "Khi update/remove: đúng họ tên (people), tên đơn (forms), tên cơ sở (offices) hoặc tiêu đề (areas) hiện có" },
                data: { type: "object", description: "people: honorific, name, role, phone, email, address, link. forms: title, note, link. offices: label, address, note, mapQuery. areas: title, items (toàn bộ danh sách, cách nhau dấu phẩy)" },
              },
              required: ["list", "op"],
            },
          },
          confirmedBlanks: { type: "boolean", description: "Chỉ đặt true sau khi người dùng đã được hỏi về các trường thiếu và đồng ý để trống" },
          uncertain: { type: "array", items: { type: "string" }, description: "Tên trường hoặc mục bạn không chắc" },
        },
        required: ["key"],
      },
    },
    async propose(input) {
      const key = String(input.key);
      if (!isBoard(key)) return { error: "Không có bảng này." };
      const ask = askMissing(input);
      if (ask) return { error: ask };
      const out = patch(await load(key), input);
      if ("error" in out) return { error: out.error as string };
      if (!out.rows.length) return { error: "Không có gì để thay đổi." };
      if (out.rows.length > 80) return { error: "Quá nhiều thay đổi trong một đề xuất, hãy chia nhỏ (tối đa 80 dòng)." };
      return { title: `Sửa bảng ${BOARD_LABELS[key]}`, rows: out.rows, risk: out.removes ? "danger" : "write", undoable: true, input };
    },
    async apply(input, ctx) {
      const key = String(input.key);
      const before = await load(key); // áp lên dữ liệu mới nhất để không đè lên thay đổi khác
      const out = patch(before, input);
      if ("error" in out) throw new Error(out.error as string);
      const r = await callApi(ctx, "PUT", API, { json: { key, data: out.data } });
      if (!r.ok) throw new Error(apiError(r));
      const kept = uploadNames(out.data);
      if ([...uploadNames(before)].some((n) => !kept.has(n))) return { result: { key } };
      return { result: { key }, undo: { steps: [{ method: "PUT", path: API, json: { key, data: before } }], note: "Hoàn tác sẽ đưa cả bảng về như trước khi áp dụng." } };
    },
  },
];