/* eslint-disable @typescript-eslint/no-explicit-any */
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { audit } from "@/lib/audit";
import { normKey } from "@/lib/normalize";
import Posting from "@/models/Posting";
import TickerItem from "@/models/TickerItem";
import BulletinCard from "@/models/BulletinCard";
import BulletinCategory from "@/models/BulletinCategory";
import Section from "@/models/Section";
import CaseCategory from "@/models/CaseCategory";
import Hearing from "@/models/Hearing";
import AuditLog from "@/models/AuditLog";
import AiAction from "@/models/AiAction";
import { callApi, apiError, type Ctx } from "./internalApi";
import { loadAtt, attBlob } from "./files";
import { redact } from "./redact";
import { uploadNames } from "@/lib/uploadCleanup";
import { boardReads, boardWrites } from "./boardTools";

/* ====================================================================== */
/*  Kiểu & tiện ích                                                       */
/* ====================================================================== */
export type ToolCtx = Ctx & { conversationId?: string };
type Row = { label: string; before?: string; after?: string; uncertain?: boolean };
type UndoPlan = { steps: { method: "POST" | "PUT" | "PATCH" | "DELETE"; path: string; json: unknown }[]; note?: string };
type Proposal = { title: string; summary?: string; rows: Row[]; risk: "write" | "danger"; undoable: boolean; input: any };
type ToolDef = { name: string; description: string; input_schema: any };
/**
 * Dữ liệu MỘT phiên xử được phép gửi cho dịch vụ AI bên ngoài. Chỉ liệt kê trường cần dùng (không gửi hội thẩm, nội dung tranh chấp, ghi chú).
 * Vụ không công khai: che tên đương sự; số hồ sơ chỉ giữ khi người hỏi đã gõ đúng số đó.
 */
function hearingForAi(h: any, askedCaseNumber = "") {
  const hidden = !!h.isRestricted;
  const knownNumber = !!askedCaseNumber && String(h.caseNumber || "").toUpperCase() === askedCaseNumber.toUpperCase();
  return {
    date: h.dateKey,
    time: h.time,
    room: h.roomLabel,
    caseNumber: hidden && !knownNumber ? "—" : h.caseNumber,
    title: hidden ? "Vụ án không công khai" : redact(h.title),
    judge: h.judge,
    status: h.status,
  };
}

export type ReadTool = { kind: "read"; def: ToolDef; run(input: any, ctx: ToolCtx): Promise<any> };
export type WriteTool = {
  kind: "write";
  def: ToolDef;
  propose(input: any, ctx: ToolCtx): Promise<Proposal | { error: string }>;
  apply(input: any, ctx: ToolCtx): Promise<{ result: any; undo?: UndoPlan }>;
};

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const hasOwn = (o: any, k: string) => o && Object.prototype.hasOwnProperty.call(o, k);
const validId = (v: unknown) => typeof v === "string" && mongoose.isValidObjectId(v);
const vnDate = (d: any) => (d ? new Date(d).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
const todayVN = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const iso = (d: any) => (d ? new Date(d).toISOString() : null);
/** "" / null → null (bỏ giá trị); chuỗi ngày hợp lệ → Date; còn lại → undefined (không hợp lệ) */
const toDate = (v: unknown): Date | null | undefined => {
  if (v === null || v === "") return null;
  if (typeof v !== "string") return undefined;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? undefined : d;
};
const show = (v: any, kind?: "date" | "bool") => {
  if (v === null || v === undefined || v === "") return "—";
  if (kind === "bool") return v ? "Có" : "Không";
  if (kind === "date") return vnDate(v) || "—";
  return String(v).slice(0, 600);
};
const uncertainSet = (input: any) => new Set<string>(Array.isArray(input?.uncertain) ? input.uncertain.map(String) : []);
const trim = (o: any, max = 12000) => {
  const t = JSON.stringify(o);
  return t.length > max ? t.slice(0, max) + "…(đã cắt bớt)" : t;
};
const UNC = { type: "array", items: { type: "string" }, description: "Tên các trường mà bạn KHÔNG chắc chắn (mờ, thiếu, phải đoán) để người dùng kiểm tra lại." };

/* ====================================================================== */
/*  CÔNG CỤ ĐỌC (chạy ngay)                                               */
/* ====================================================================== */
const reads: ReadTool[] = [
  {
    kind: "read",
    def: { name: "list_sections", description: "Liệt kê các chuyên mục niêm yết/thông báo (key để dùng khi đăng bài).", input_schema: { type: "object", properties: {} } },
    async run() {
      await connectDB();
      const items = await Section.find().sort({ order: 1 }).select("key label active").lean<any[]>();
      return items.map((s) => ({ key: s.key, label: s.label, active: s.active }));
    },
  },
  {
    kind: "read",
    def: {
      name: "list_postings",
      description: "Liệt kê bài niêm yết/thông báo (mới nhất trước). Dùng để tìm id trước khi sửa/xóa hoặc kiểm tra trùng.",
      input_schema: { type: "object", properties: { sectionKey: { type: "string" }, q: { type: "string", description: "Từ khóa trong tiêu đề" }, limit: { type: "integer" } } },
    },
    async run(i) {
      await connectDB();
      const f: any = {};
      if (str(i.sectionKey)) f.sectionKey = str(i.sectionKey).toLowerCase();
      if (str(i.q, 80)) f.title = new RegExp(str(i.q, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      const items = await Posting.find(f).sort({ pinned: -1, publishedAt: -1 }).limit(Math.min(40, Number(i.limit) || 25)).lean<any[]>();
      return items.map((p) => ({ id: String(p._id), sectionKey: p.sectionKey, title: p.title, content: str(p.content, 150), publishedAt: iso(p.publishedAt), expiresAt: iso(p.expiresAt), pinned: p.pinned, active: p.active, hasFile: !!p.fileUrl }));
    },
  },
  {
    kind: "read",
    def: { name: "list_ticker", description: "Liệt kê các dòng trong băng chữ chạy ngang.", input_schema: { type: "object", properties: {} } },
    async run() {
      await connectDB();
      const items = await TickerItem.find().sort({ order: 1 }).lean<any[]>();
      return items.map((t) => ({ id: String(t._id), text: t.text, href: t.href, active: t.active }));
    },
  },
  {
    kind: "read",
    def: { name: "list_bulletin_categories", description: "Liệt kê danh mục của Bản tin hoạt động (key dùng khi thêm card).", input_schema: { type: "object", properties: {} } },
    async run() {
      await connectDB();
      const items = await BulletinCategory.find().sort({ order: 1 }).select("key label description active").lean<any[]>();
      return items.map((c) => ({ key: c.key, label: c.label, description: str(c.description, 120), active: c.active }));
    },
  },
  {
    kind: "read",
    def: {
      name: "list_bulletin_cards",
      description: "Liệt kê card bản tin (tìm id trước khi sửa/xóa, hoặc kiểm tra trùng).",
      input_schema: { type: "object", properties: { categoryKey: { type: "string" }, q: { type: "string" }, limit: { type: "integer" } } },
    },
    async run(i) {
      await connectDB();
      const f: any = {};
      if (str(i.categoryKey)) f.categoryKey = str(i.categoryKey).toLowerCase();
      if (str(i.q, 80)) f.title = new RegExp(str(i.q, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      const items = await BulletinCard.find(f).sort({ createdAt: -1 }).limit(Math.min(40, Number(i.limit) || 20)).lean<any[]>();
      return items.map((c) => ({ id: String(c._id), categoryKey: c.categoryKey, title: c.title, caption: str(c.caption, 120), active: c.active, priority: c.priority, pinned: c.pinned, expiresAt: iso(c.expiresAt), files: (c.attachments || []).length }));
    },
  },
  {
    kind: "read",
    def: { name: "list_case_categories", description: "Liệt kê loại án (mã DS, HS, KDTM…).", input_schema: { type: "object", properties: {} } },
    async run() {
      await connectDB();
      const items = await CaseCategory.find().sort({ order: 1 }).select("code label active").lean<any[]>();
      return items.map((c) => ({ code: c.code, label: c.label, active: c.active }));
    },
  },
  {
    kind: "read",
    def: {
      name: "search_hearings",
      description: "Tra cứu lịch xét xử đã có trong hệ thống: theo ngày (dd/mm/yyyy hoặc yyyy-mm-dd), số hồ sơ, hoặc từ khóa (tên đương sự…). Dùng để kiểm tra trùng trước khi nhập.",
      input_schema: { type: "object", properties: { date: { type: "string" }, caseNumber: { type: "string" }, q: { type: "string" }, limit: { type: "integer" } } },
    },
    async run(i) {
      await connectDB();
      const f: any = {};
      const d = str(i.date, 20);
      if (d) {
        const m = d.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
        f.dateKey = m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : d.slice(0, 10);
      }
      if (str(i.caseNumber, 60)) f.caseNumber = new RegExp(str(i.caseNumber, 60).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      if (str(i.q, 80)) f.searchText = new RegExp(normKey(str(i.q, 80)).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      if (!Object.keys(f).length) return { error: "Cần ít nhất một điều kiện: date, caseNumber hoặc q." };
      // Tìm theo từ khóa (vd tên người) thì loại vụ không công khai, tránh xác nhận "người này có trong vụ kín"
      if (f.searchText) f.isRestricted = { $ne: true };
      const limit = Math.min(50, Number(i.limit) || 30);
      const [total, items] = await Promise.all([Hearing.countDocuments(f), Hearing.find(f).sort({ dateKey: 1, time: 1 }).limit(limit).lean<any[]>()]);
      return { total, items: items.map((h) => hearingForAi(h, str(i.caseNumber, 60))) };
    },
  },
  {
    kind: "read",
    def: { name: "get_overview", description: "Số liệu tổng quan: lịch xét xử hôm nay/7 ngày tới, bài niêm yết đang hiện, card bản tin.", input_schema: { type: "object", properties: {} } },
    async run() {
      await connectDB();
      const today = todayVN();
      const end = new Date(Date.now() + 7 * 86400_000);
      const endKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(end);
      const now = new Date();
      const alive = { active: true, $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }] };
      const [hToday, hNext7, hPostponed, post, cards, ticker] = await Promise.all([
        Hearing.countDocuments({ dateKey: today }),
        Hearing.countDocuments({ dateKey: { $gte: today, $lte: endKey } }),
        Hearing.countDocuments({ dateKey: { $gte: today }, status: "postponed" }),
        Posting.countDocuments(alive),
        BulletinCard.countDocuments(alive),
        TickerItem.countDocuments({ active: true }),
      ]);
      return { homNay: today, lichXetXuHomNay: hToday, lichXetXu7NgayToi: hNext7, phienHoanTuHomNayTroDi: hPostponed, baiNiemYetDangHien: post, cardBanTinDangHien: cards, dongBangChuChay: ticker };
    },
  },
  {
    kind: "read",
    def: { name: "read_audit_log", description: "Đọc nhật ký quản trị gần đây (ai làm gì, lúc nào).", input_schema: { type: "object", properties: { limit: { type: "integer" } } } },
    async run(i) {
      await connectDB();
      const items = await AuditLog.find().sort({ at: -1 }).limit(Math.min(40, Number(i.limit) || 20)).lean<any[]>();
      return items.map((a) => ({ at: vnDate(a.at), admin: a.admin || "(không rõ)", action: a.action, detail: a.detail }));
    },
  },
  {
    kind: "read",
    def: {
      name: "preview_hearing_import",
      description: "Xem thử một file Excel lịch xét xử đã đính kèm (CHƯA ghi vào hệ thống): số dòng, khoảng ngày, dòng lỗi, bao nhiêu dòng sẽ thêm mới/cập nhật.",
      input_schema: { type: "object", properties: { attachmentId: { type: "string" } }, required: ["attachmentId"] },
    },
    async run(i, ctx) {
      const a = await loadAtt(str(i.attachmentId, 40), ctx.adminName);
      if (!a || a.att.kind !== "xlsx") return { error: "Không thấy file Excel với attachmentId này." };
      const form = new FormData();
      form.append("file", await attBlob(a.file), a.att.name);
      const r = await callApi(ctx, "POST", "/api/hearings/import/preview", { form });
      if (!r.ok) return { error: apiError(r), errors: r.data?.errors };
      return { filename: r.data.filename, stats: r.data.stats, newCategories: r.data.newCategories, errors: r.data.errors, warnings: r.data.warnings, sample: (r.data.sample || []).map((h: any) => hearingForAi(h)) };
    },
  },
];

/* ====================================================================== */
/*  CÔNG CỤ GHI: niêm yết / băng chữ chạy / card bản tin                  */
/* ====================================================================== */
type Field = { k: string; l: string; kind?: "date" | "bool" | "text"; update?: boolean; create?: boolean };
type Entity = {
  key: string; // posting | ticker | card
  noun: string; // "bài niêm yết"
  model: any;
  api: string; // /api/admin/postings
  fields: Field[];
  restore: string[]; // trường dùng để tạo lại khi hoàn tác xóa
  titleOf: (d: any) => string;
  schema: Record<string, any>; // thuộc tính JSON schema cho các trường
  required: string[];
  extra?: (d: any) => Row[];
};

const ENTITIES: Entity[] = [
  {
    key: "posting",
    noun: "bài niêm yết/thông báo",
    model: Posting,
    api: "/api/admin/postings",
    fields: [
      { k: "sectionKey", l: "Chuyên mục" },
      { k: "title", l: "Tiêu đề" },
      { k: "content", l: "Nội dung ngắn" },
      { k: "publishedAt", l: "Ngày đăng", kind: "date" },
      { k: "expiresAt", l: "Hết hạn", kind: "date" },
      { k: "pinned", l: "Ghim lên đầu", kind: "bool" },
      { k: "active", l: "Đang hiện", kind: "bool", create: false },
    ],
    restore: ["sectionKey", "title", "content", "fileUrl", "fileType", "publishedAt", "expiresAt", "pinned"],
    titleOf: (d) => d.title,
    required: ["sectionKey", "title"],
    schema: {
      sectionKey: { type: "string", description: "key chuyên mục (lấy từ list_sections)" },
      title: { type: "string" },
      content: { type: "string", description: "Nội dung/tóm tắt ngắn dạng chữ thường" },
      publishedAt: { type: "string", description: "Ngày đăng, ISO. Bỏ trống = bây giờ" },
      expiresAt: { type: "string", description: "Ngày hết hạn, ISO. Bỏ trống = không hết hạn" },
      pinned: { type: "boolean" },
      active: { type: "boolean", description: "false = ẩn bài" },
    },
  },
  {
    key: "ticker",
    noun: "dòng băng chữ chạy",
    model: TickerItem,
    api: "/api/admin/ticker",
    fields: [
      { k: "text", l: "Nội dung" },
      { k: "href", l: "Liên kết" },
      { k: "active", l: "Đang hiện", kind: "bool", create: false },
    ],
    restore: ["text", "href"],
    titleOf: (d) => d.text,
    required: ["text"],
    schema: {
      text: { type: "string", description: "Tối đa 300 ký tự. Có thể chèn {tu_ngay} {den_ngay} {cap_nhat} để lấy số liệu thật." },
      href: { type: "string", description: "Đường dẫn nội bộ (/danh-muc/...) hoặc https://… ; bỏ trống = không bấm được" },
      active: { type: "boolean" },
    },
  },
  {
    key: "card",
    noun: "card bản tin",
    model: BulletinCard,
    api: "/api/admin/bulletin/cards",
    fields: [
      { k: "categoryKey", l: "Danh mục bản tin" },
      { k: "title", l: "Tiêu đề" },
      { k: "caption", l: "Mô tả" },
      { k: "priority", l: "Mức độ (normal/notice/urgent)" },
      { k: "pinned", l: "Ghim", kind: "bool" },
      { k: "expiresAt", l: "Tự ẩn sau", kind: "date" },
      { k: "slideSeconds", l: "Giây mỗi trang" },
      { k: "active", l: "Đang hiện", kind: "bool", create: false },
    ],
    restore: ["categoryKey", "title", "caption", "imageUrl", "linkUrl", "attachments", "slideSeconds", "priority", "pinned", "expiresAt", "active"],
    titleOf: (d) => d.title,
    required: ["categoryKey", "title"],
    schema: {
      categoryKey: { type: "string", description: "key danh mục bản tin (lấy từ list_bulletin_categories)" },
      title: { type: "string" },
      caption: { type: "string", description: "Đoạn mô tả ngắn" },
      priority: { type: "string", enum: ["normal", "notice", "urgent"], description: "normal=bình thường, notice=lưu ý, urgent=khẩn (chỉ khi thật sự khẩn, tối đa 2 thẻ khẩn cùng lúc)" },
      pinned: { type: "boolean" },
      expiresAt: { type: "string", description: "Hết thời điểm này thẻ tự ẩn. ISO" },
      slideSeconds: { type: "integer", description: "2–120, mặc định 8" },
      active: { type: "boolean" },
    },
  },
];

/** Tải các tệp đính kèm lên đúng nơi lưu của từng loại, dùng API tải lên có sẵn (giữ nguyên kiểm tra định dạng/dung lượng). */
async function uploadAttachments(ent: Entity, ids: string[], ctx: ToolCtx) {
  const out: { url: string; name: string; type: string }[] = [];
  for (const id of ids) {
    const a = await loadAtt(id, ctx.adminName);
    if (!a) throw new Error("Tệp đính kèm đã hết hạn lưu tạm (24 giờ). Hãy gửi lại tệp.");
    if (ent.key === "posting") {
      const form = new FormData();
      form.append("file", await attBlob(a.file), a.att.name);
      const r = await callApi(ctx, "POST", "/api/admin/postings/upload", { form });
      if (!r.ok) throw new Error(apiError(r));
      out.push({ url: r.data.url, name: r.data.originalName || a.att.name, type: r.data.fileType });
    } else {
      const r = await callApi(ctx, "POST", "/api/admin/bulletin/upload", {
        raw: { body: await attBlob(a.file), headers: { "Content-Type": "application/octet-stream", "X-File-Name": encodeURIComponent(a.att.name) } },
      });
      if (!r.ok) throw new Error(apiError(r));
      out.push({ url: r.data.url, name: r.data.originalName || a.att.name, type: r.data.fileType });
    }
  }
  return out;
}

function plain(ent: Entity, d: any): Record<string, any> {
  const o: Record<string, any> = {};
  for (const k of ent.restore) {
    const v = d[k];
    o[k] = v instanceof Date ? v.toISOString() : v === undefined ? null : v;
  }
  if (Array.isArray(d.attachments)) o.attachments = d.attachments.map((a: any) => ({ url: a.url, name: a.name, caption: a.caption, type: a.type }));
  return o;
}

function crudTools(ent: Entity): WriteTool[] {
  const props = ent.schema;
  const FIELD_KEYS = ent.fields.map((f) => f.k);
  const maxFiles = ent.key === "posting" ? 1 : 10;
  const nm = ent.key === "card" ? "bulletin_card" : ent.key === "ticker" ? "ticker_item" : "posting"; // tên công cụ

  /* ---------- tạo mới ---------- */
  const create: WriteTool = {
    kind: "write",
    def: {
      name: `create_${nm}`,
      description: `Đề xuất TẠO MỚI ${ent.noun}.${ent.key !== "ticker" ? " Có thể đính kèm tệp người dùng đã gửi trong chat bằng attachmentIds." : ""}`,
      input_schema: {
        type: "object",
        properties: {
          ...Object.fromEntries(Object.entries(props).filter(([k]) => k !== "active")),
          ...(ent.key !== "ticker" ? { attachmentIds: { type: "array", items: { type: "string" }, maxItems: maxFiles, description: `attachmentId của tệp đính kèm (tối đa ${maxFiles})` } } : {}),
          confirmedBlanks: { type: "boolean", description: "Chỉ đặt true sau khi người dùng đã được hỏi về các trường thiếu và đồng ý để trống" },
          uncertain: UNC,
        },
        required: ent.required,
      },
    },
    async propose(i, ctx) {
      const unc = uncertainSet(i);
      const input: any = {};
      for (const f of ent.fields) {
        if (f.create === false || !hasOwn(i, f.k)) continue;
        if (f.kind === "date") {
          const d = toDate(i[f.k]);
          if (d === undefined) return { error: `Ngày không hợp lệ ở trường "${f.k}": ${String(i[f.k])}` };
          input[f.k] = d ? d.toISOString() : null;
        } else if (f.kind === "bool") input[f.k] = i[f.k] === true;
        else if (f.k === "slideSeconds") input[f.k] = Math.min(120, Math.max(2, Number(i[f.k]) || 8));
        else input[f.k] = str(i[f.k], f.k === "content" || f.k === "caption" ? 4000 : 400);
      }
      for (const r of ent.required) if (!input[r]) return { error: `Thiếu trường bắt buộc "${r}". Hãy hỏi lại người dùng.` };
      if (ent.key === "posting" && !(await Section.exists({ key: String(input.sectionKey).toLowerCase() }))) return { error: `Chuyên mục "${input.sectionKey}" không tồn tại. Gọi list_sections để lấy key đúng.` };
      if (ent.key === "card" && !(await BulletinCategory.exists({ key: String(input.categoryKey).toLowerCase() }))) return { error: `Danh mục bản tin "${input.categoryKey}" không tồn tại. Gọi list_bulletin_categories.` };
      if (ent.key === "ticker" && String(input.text).length > 300) return { error: "Nội dung băng chữ chạy tối đa 300 ký tự." };
      const ids = (Array.isArray(i.attachmentIds) ? i.attachmentIds.map(String) : []).slice(0, maxFiles);
      const names: string[] = [];
      for (const id of ids) {
        const a = await loadAtt(id, ctx.adminName);
        if (!a) return { error: `Không thấy tệp attachmentId=${id} (có thể đã hết 24 giờ lưu tạm).` };
        if (ent.key === "posting" && a.att.kind === "video") return { error: "Bài niêm yết không nhận video. Video chỉ đưa được vào Bản tin." };
        if (ent.key === "posting" && !["image", "pdf", "xlsx"].includes(a.att.kind)) return { error: "Bài niêm yết chỉ nhận ảnh, PDF hoặc Excel/Word." };
        names.push(a.att.name);
      }
      input.attachmentIds = ids;
      const want = ent.key === "posting" ? ["content", "expiresAt"] : ent.key === "card" ? ["caption", "expiresAt"] : ["href"];
      const miss = ent.fields.filter((f) => want.includes(f.k) && !input[f.k]).map((f) => f.l);
      if (miss.length && i.confirmedBlanks !== true) return { error: `Chưa tạo đề xuất. Còn thiếu: ${miss.join(", ")}. Hãy hỏi người dùng. Nếu họ trả lời là không có hoặc để trống, gọi lại với confirmedBlanks=true.` };
      const rows: Row[] = ent.fields.filter((f) => f.create !== false).map((f) => ({ label: f.l, after: show(input[f.k], f.kind === "text" ? undefined : (f.kind as any)), uncertain: unc.has(f.k) }));
      if (names.length) rows.push({ label: "Tệp đính kèm", after: names.join(", ") });
      return { title: `Thêm ${ent.noun}: ${ent.titleOf(input)}`.slice(0, 190), rows, risk: "write", undoable: true, input };
    },
    async apply(input, ctx) {
      const body: any = { ...input };
      delete body.attachmentIds;
      if (input.attachmentIds?.length) {
        const ups = await uploadAttachments(ent, input.attachmentIds, ctx);
        if (ent.key === "posting") {
          body.fileUrl = ups[0].url;
          body.fileType = ups[0].type;
        } else {
          body.attachments = ups.map((u) => ({ url: u.url, name: u.name, caption: "", type: u.type }));
          const img = ups.find((u) => u.type === "image");
          if (img) body.imageUrl = img.url;
        }
      }
      const r = await callApi(ctx, "POST", ent.api, { json: body });
      if (!r.ok) throw new Error(apiError(r));
      const id = String(r.data.item?._id || "");
      return { result: { id, warn: r.data.warn }, undo: { steps: [{ method: "DELETE", path: ent.api, json: { id } }], note: "Hoàn tác sẽ xóa cả tệp đã tải lên (nếu không nơi nào khác dùng)." } };
    },
  };

  /* ---------- sửa ---------- */
  const update: WriteTool = {
    kind: "write",
    def: {
      name: `update_${nm}`,
      description: `Đề xuất SỬA ${ent.noun}. Chỉ gửi những trường cần đổi. Phải có id thật (lấy từ ${ent.key === "posting" ? "list_postings" : ent.key === "ticker" ? "list_ticker" : "list_bulletin_cards"}).`,
      input_schema: { type: "object", properties: { id: { type: "string" }, ...props, uncertain: UNC }, required: ["id"] },
    },
    async propose(i) {
      if (!validId(i.id)) return { error: "id không hợp lệ. Hãy tìm id bằng công cụ liệt kê." };
      await connectDB();
      const before: any = await ent.model.findById(i.id).lean();
      if (!before) return { error: "Không tìm thấy bản ghi với id này." };
      const unc = uncertainSet(i);
      const changes: any = {};
      const rows: Row[] = [];
      for (const f of ent.fields) {
        if (!hasOwn(i, f.k)) continue;
        let v: any;
        if (f.kind === "date") {
          const d = toDate(i[f.k]);
          if (d === undefined) return { error: `Ngày không hợp lệ ở "${f.k}".` };
          v = d ? d.toISOString() : null;
        } else if (f.kind === "bool") v = i[f.k] === true;
        else if (f.k === "slideSeconds") v = Math.min(120, Math.max(2, Number(i[f.k]) || 8));
        else v = str(i[f.k], f.k === "content" || f.k === "caption" ? 4000 : 400);
        if (ent.required.includes(f.k) && !v) return { error: `"${f.k}" không được để trống.` };
        const was = f.kind === "date" ? iso(before[f.k]) : before[f.k];
        if ((was ?? null) === (v ?? null) || (was ?? "") === (v ?? "")) continue; // không đổi
        changes[f.k] = v;
        rows.push({ label: f.l, before: show(before[f.k], f.kind as any), after: show(v, f.kind as any), uncertain: unc.has(f.k) });
      }
      if (!rows.length) return { error: "Không có thay đổi nào so với dữ liệu hiện tại." };
      const undoVals: any = {};
      for (const k of Object.keys(changes)) {
        const was = before[k];
        undoVals[k] = was instanceof Date ? was.toISOString() : was ?? (FIELD_KEYS.includes(k) ? "" : null);
      }
      return { title: `Sửa ${ent.noun}: ${str(ent.titleOf(before), 120)}`, rows, risk: "write", undoable: true, input: { id: i.id, changes, undoVals } };
    },
    async apply(input, ctx) {
      const r = await callApi(ctx, "PATCH", ent.api, { json: { id: input.id, ...input.changes } });
      if (!r.ok) throw new Error(apiError(r));
      return { result: { id: input.id, warn: r.data.warn }, undo: { steps: [{ method: "PATCH", path: ent.api, json: { id: input.id, ...input.undoVals } }] } };
    },
  };

  /* ---------- xóa ---------- */
  const del: WriteTool = {
    kind: "write",
    def: {
      name: `delete_${nm}`,
      description: `Đề xuất XÓA ${ent.noun}. Chỉ dùng khi người dùng yêu cầu rõ ràng. Nếu chỉ cần ẩn thì dùng update_${nm} với active=false.`,
      input_schema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    },
    async propose(i) {
      if (!validId(i.id)) return { error: "id không hợp lệ. Hãy tìm id bằng công cụ liệt kê." };
      await connectDB();
      const before: any = await ent.model.findById(i.id).lean();
      if (!before) return { error: "Không tìm thấy bản ghi với id này." };
      const rows: Row[] = ent.fields.filter((f) => f.create !== false || f.k === "active").map((f) => ({ label: f.l, before: show(before[f.k], f.kind as any) }));
      if (ent.key === "posting" && before.fileUrl) rows.push({ label: "Tệp đính kèm", before: before.fileUrl });
      if (ent.key === "card") rows.push({ label: "Số tệp đính kèm", before: String((before.attachments || []).length) });
      const snapshot = plain(ent, before);
      const hasFile = uploadNames(snapshot).size > 0; // xóa bản ghi là xóa luôn tệp, nên không hoàn tác được
      return {
        title: `XÓA ${ent.noun}: ${str(ent.titleOf(before), 120)}`,
        summary: hasFile ? "Tệp đính kèm sẽ bị XÓA VĨNH VIỄN (nếu không nơi nào khác dùng). Không hoàn tác được." : "Hoàn tác sẽ tạo lại bản ghi (id mới, vị trí/thứ tự trong bố cục có thể khác).",
        rows,
        risk: "danger",
        undoable: !hasFile,
        input: { id: i.id, snapshot },
      };
    },
    async apply(input, ctx) {
      const r = await callApi(ctx, "DELETE", ent.api, { json: { id: input.id } });
      if (!r.ok) throw new Error(apiError(r));
      if (uploadNames(input.snapshot).size) return { result: { id: input.id } };
      const snap = { ...input.snapshot };
      if (ent.key === "card" && snap.active === false) snap.active = true; // POST luôn tạo ở trạng thái hiện
      return { result: { id: input.id }, undo: { steps: [{ method: "POST", path: ent.api, json: snap }], note: "Bản ghi được tạo lại với id mới." } };
    },
  };

  return [create, update, del];
}

/* ====================================================================== */
/*  Nhập lịch xét xử                                                      */
/* ====================================================================== */
const HEADERS = ["Ngày xét xử", "Giờ xét xử", "Phòng xét xử", "Hình thức xử", "Tên hồ sơ", "Hồ sơ vụ án", "Quan hệ tranh chấp", "Thẩm phán", "Thư ký", "Viện kiểm sát", "Ghi chú"];
const HEARING_KEYS = ["date", "time", "room", "format", "title", "caseNumber", "dispute", "judge", "clerk", "procuracy", "note"] as const;

async function buildHearingXlsx(rows: any[]): Promise<Buffer> {
  const ExcelJS = (await import("exceljs")).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Lịch xét xử");
  ws.addRow(HEADERS);
  for (const r of rows) ws.addRow(HEARING_KEYS.map((k) => r[k] ?? ""));
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const rowSchema = {
  type: "object",
  properties: {
    date: { type: "string", description: "Ngày xét xử dd/mm/yyyy" },
    time: { type: "string", description: "Giờ HH:mm" },
    room: { type: "string", description: "Phòng xét xử, chép đúng như tài liệu" },
    format: { type: "string", description: "Hình thức xử (trực tiếp/trực tuyến), nếu có" },
    title: { type: "string", description: "Tên hồ sơ (các bên đương sự)" },
    caseNumber: { type: "string", description: "Số hồ sơ vụ án, chép NGUYÊN VĂN" },
    dispute: { type: "string" },
    judge: { type: "string" },
    clerk: { type: "string" },
    procuracy: { type: "string" },
    note: { type: "string" },
    uncertain: UNC,
  },
  required: ["date", "time", "room", "title", "caseNumber"],
};

async function hearingPreview(ctx: ToolCtx, buf: Buffer | Blob, name: string) {
  const form = new FormData();
  form.append("file", buf instanceof Blob ? buf : new Blob([new Uint8Array(buf)]), name);
  return callApi(ctx, "POST", "/api/hearings/import/preview", { form });
}

const hearingTools: WriteTool[] = [
  {
    kind: "write",
    def: {
      name: "import_hearings_from_rows",
      description:
        "Đề xuất NHẬP LỊCH XÉT XỬ từ các dòng bạn đã đọc được trong ảnh/PDF/văn bản. Hệ thống tự kiểm tra thử (dòng lỗi, trùng) trước khi hiện thẻ xác nhận. Nếu có dòng lỗi, công cụ trả lỗi: hãy sửa hoặc hỏi lại người dùng. Chế độ luôn là upsert (trùng ngày+giờ+phòng+số hồ sơ thì cập nhật). Tối đa 200 dòng/lần.",
      input_schema: { type: "object", properties: { rows: { type: "array", items: rowSchema, maxItems: 200 }, sourceName: { type: "string", description: "Tên tệp nguồn, để ghi chú" } }, required: ["rows"] },
    },
    async propose(i, ctx) {
      const rows = (Array.isArray(i.rows) ? i.rows : []).slice(0, 200).map((r: any) => {
        const o: any = {};
        for (const k of HEARING_KEYS) o[k] = str(r?.[k], k === "title" ? 600 : 200);
        o.uncertain = Array.isArray(r?.uncertain) ? r.uncertain.map(String).slice(0, 12) : [];
        return o;
      });
      if (!rows.length) return { error: "Chưa có dòng nào để nhập." };
      const buf = await buildHearingXlsx(rows);
      const r = await hearingPreview(ctx, buf, "ai-lich-xet-xu.xlsx");
      if (!r.ok) return { error: `Kiểm tra thử không đạt: ${apiError(r)}${r.data?.errors?.length ? " · " + JSON.stringify(r.data.errors).slice(0, 700) : ""}` };
      if (r.data.errors?.length) return { error: `Có ${r.data.errors.length} dòng lỗi, chưa tạo đề xuất. Chi tiết: ${JSON.stringify(r.data.errors).slice(0, 900)}. Hãy sửa dòng lỗi hoặc hỏi người dùng rồi gọi lại.` };
      const st = r.data.stats || {};
      const out: Row[] = [
        { label: "Số dòng", after: String(rows.length) },
        { label: "Khoảng ngày", after: `${st.dateFrom || "?"} → ${st.dateTo || "?"}` },
        { label: "Sẽ thêm mới / cập nhật", after: `${st.wouldInsert ?? "?"} / ${st.wouldUpdate ?? "?"}` },
      ];
      if (r.data.newCategories?.length) out.push({ label: "Loại án mới tự thêm", after: r.data.newCategories.map((c: any) => c.code).join(", ") });
      if (r.data.warnings?.length) out.push({ label: "Cảnh báo", after: `${r.data.warnings.length} (vd: ${String(r.data.warnings[0]?.message || "").slice(0, 120)})`, uncertain: true });
      rows.slice(0, 40).forEach((x: any, n: number) =>
        out.push({ label: `Dòng ${n + 1}`, after: `${x.date} ${x.time} · ${x.room} · ${x.caseNumber} · ${x.title}${x.judge ? " · TP: " + x.judge : ""}`.slice(0, 590), uncertain: x.uncertain.length > 0 }),
      );
      if (rows.length > 40) out.push({ label: "…", after: `và ${rows.length - 40} dòng nữa` });
      return {
        title: `Nhập ${rows.length} dòng lịch xét xử`,
        summary: "Ghi vào lịch xét xử CÔNG KHAI trên website. Không hoàn tác tự động được: hãy kiểm tra kỹ các dòng bị đánh dấu.",
        rows: out,
        risk: "danger",
        undoable: false,
        input: { rows },
      };
    },
    async apply(input, ctx) {
      const buf = await buildHearingXlsx(input.rows);
      const form = new FormData();
      form.append("file", new Blob([new Uint8Array(buf)]), "ai-lich-xet-xu.xlsx");
      form.append("mode", "upsert");
      const r = await callApi(ctx, "POST", "/api/hearings/import/commit", { form });
      if (!r.ok) throw new Error(apiError(r));
      const { inserted, updated, newCategories, batchId } = r.data;
      return { result: { inserted, updated, newCategories, batchId } };
    },
  },
  {
    kind: "write",
    def: {
      name: "import_hearings_from_attachment",
      description: "Đề xuất NHẬP file Excel lịch xét xử người dùng đã gửi (đúng mẫu cột của hệ thống). mode=upsert (mặc định, thêm/cập nhật) hoặc replace (XÓA lịch của các ngày có trong file rồi nạp lại, chỉ khi người dùng yêu cầu rõ).",
      input_schema: { type: "object", properties: { attachmentId: { type: "string" }, mode: { type: "string", enum: ["upsert", "replace"] } }, required: ["attachmentId"] },
    },
    async propose(i, ctx) {
      const a = await loadAtt(str(i.attachmentId, 40), ctx.adminName);
      if (!a || a.att.kind !== "xlsx") return { error: "Không thấy file Excel với attachmentId này." };
      const mode = i.mode === "replace" ? "replace" : "upsert";
      const r = await hearingPreview(ctx, await attBlob(a.file), a.att.name);
      if (!r.ok) return { error: `Kiểm tra thử không đạt: ${apiError(r)}` };
      const st = r.data.stats || {};
      const rows: Row[] = [
        { label: "Tệp", after: a.att.name },
        { label: "Chế độ", after: mode === "replace" ? "THAY THẾ: xóa lịch của các ngày có trong file rồi nạp lại" : "Thêm mới / cập nhật (giữ phần còn lại)", uncertain: mode === "replace" },
        { label: "Khoảng ngày", after: `${st.dateFrom || "?"} → ${st.dateTo || "?"}` },
        { label: "Sẽ thêm mới / cập nhật", after: `${st.wouldInsert ?? "?"} / ${st.wouldUpdate ?? "?"}` },
      ];
      if (mode === "replace") rows.push({ label: "Lịch hiện có trong các ngày đó (sẽ bị xóa)", before: String(st.existingInSameDays ?? "?"), uncertain: true });
      if (r.data.errors?.length) rows.push({ label: "Dòng lỗi (sẽ bị bỏ qua)", after: `${r.data.errors.length}`, uncertain: true });
      if (r.data.newCategories?.length) rows.push({ label: "Loại án mới tự thêm", after: r.data.newCategories.map((c: any) => c.code).join(", ") });
      (r.data.sample || []).slice(0, 10).forEach((s: any, n: number) => rows.push({ label: `Mẫu ${n + 1}`, after: `${s.dateKey || s.date || ""} ${s.time || ""} · ${s.roomLabel || s.room || ""} · ${s.caseNumber || ""} · ${s.title || ""}`.slice(0, 590) }));
      return { title: `Nhập file Excel "${a.att.name}" (${mode === "replace" ? "thay thế" : "thêm/cập nhật"})`, summary: "Ghi vào lịch xét xử CÔNG KHAI. Không hoàn tác tự động được.", rows, risk: "danger", undoable: false, input: { attachmentId: a.att.id, mode } };
    },
    async apply(input, ctx) {
      const a = await loadAtt(input.attachmentId, ctx.adminName);
      if (!a) throw new Error("File Excel đã hết hạn lưu tạm (24 giờ). Hãy gửi lại file.");
      const form = new FormData();
      form.append("file", await attBlob(a.file), a.att.name);
      form.append("mode", input.mode);
      const r = await callApi(ctx, "POST", "/api/hearings/import/commit", { form });
      if (!r.ok) throw new Error(apiError(r));
      const { inserted, updated, deleted, newCategories, batchId } = r.data;
      return { result: { inserted, updated, deleted, newCategories, batchId } };
    },
  },
];

/* ====================================================================== */
/*  Danh sách & điều phối                                                  */
/* ====================================================================== */
const writes: WriteTool[] = [...ENTITIES.flatMap(crudTools), ...hearingTools, ...boardWrites];
const allReads = [...reads, ...boardReads];
const byName = new Map<string, ReadTool | WriteTool>([...allReads, ...writes].map((t) => [t.def.name, t]));

export const TOOL_DEFS: ToolDef[] = [...allReads, ...writes].map((t) => t.def);

export type ActionDTO = { id: string; tool: string; title: string; summary: string; rows: Row[]; risk: "write" | "danger"; undoable: boolean; status: string; result?: any; error?: string };
const toDTO = (a: any): ActionDTO => ({ id: String(a._id), tool: a.tool, title: a.title, summary: a.summary || "", rows: a.rows || [], risk: a.risk, undoable: !!a.undoable && !!a.undo, status: a.status, result: a.result ?? undefined, error: a.error || undefined });
export { toDTO };

/** Chạy một công cụ do AI yêu cầu. Công cụ đọc: trả kết quả ngay. Công cụ ghi: chỉ tạo đề xuất (draft). */
export async function executeTool(name: string, input: any, ctx: ToolCtx): Promise<{ text: string; action?: ActionDTO; isError?: boolean }> {
  const tool = byName.get(name);
  if (!tool) return { text: `Không có công cụ "${name}".`, isError: true };
  try {
    if (tool.kind === "read") return { text: trim(await tool.run(input || {}, ctx)) };
    const p = await tool.propose(input || {}, ctx);
    if ("error" in p) return { text: p.error, isError: true };
    await connectDB();
    const doc = await AiAction.create({
      conversationId: ctx.conversationId && mongoose.isValidObjectId(ctx.conversationId) ? ctx.conversationId : undefined,
      tool: name,
      title: p.title,
      summary: p.summary || "",
      rows: p.rows.slice(0, 80).map((r) => ({ label: r.label, before: r.before || "", after: r.after || "", uncertain: !!r.uncertain })),
      risk: p.risk,
      undoable: p.undoable,
      input: p.input,
      status: "draft",
      createdBy: ctx.adminName,
    });
    return { text: `Đã tạo đề xuất #${doc._id} "${p.title}". CHƯA có gì thay đổi trong hệ thống: đang chờ người dùng bấm Áp dụng. Đừng nói là đã làm xong.`, action: toDTO(doc) };
  } catch (e) {
    return { text: `Lỗi khi chạy công cụ: ${(e as Error).message}`, isError: true };
  }
}

/* ---------- Áp dụng / bỏ qua / hoàn tác (do người dùng bấm nút) ---------- */
export async function applyAction(id: string, ctx: ToolCtx, confirmDanger: boolean): Promise<{ ok: boolean; action?: ActionDTO; error?: string }> {
  if (!validId(id)) return { ok: false, error: "id không hợp lệ" };
  await connectDB();
  // Chuyển draft → applying nguyên tử: bấm hai lần cũng chỉ chạy một lần
  const doc: any = await AiAction.findOneAndUpdate({ _id: id, status: "draft", createdBy: ctx.adminName }, { $set: { appliedBy: ctx.adminName } }, { new: true });
  if (!doc) return { ok: false, error: "Đề xuất không còn ở trạng thái chờ (đã áp dụng/bỏ qua hoặc không phải của bạn)." };
  if (doc.risk === "danger" && !confirmDanger) return { ok: false, error: "Việc này nhạy cảm: hãy tick ô xác nhận trước khi áp dụng." };
  const claimed: any = await AiAction.findOneAndUpdate({ _id: id, status: "draft" }, { $set: { status: "applied", appliedAt: new Date() } }, { new: true });
  if (!claimed) return { ok: false, error: "Đề xuất đang được xử lý." };
  const tool = byName.get(doc.tool);
  if (!tool || tool.kind !== "write") {
    await AiAction.updateOne({ _id: id }, { status: "failed", error: "Công cụ không còn tồn tại." });
    return { ok: false, error: "Công cụ không còn tồn tại." };
  }
  try {
    const out = await tool.apply(doc.input, ctx);
    const saved: any = await AiAction.findByIdAndUpdate(id, { status: "applied", result: out.result ?? null, undo: out.undo ?? null, error: "" }, { new: true });
    audit({ admin: ctx.adminName, ip: ctx.ip, action: "AI TRỢ LÝ: ÁP DỤNG", detail: doc.title });
    return { ok: true, action: toDTO(saved) };
  } catch (e) {
    const msg = (e as Error).message.slice(0, 500);
    const saved: any = await AiAction.findByIdAndUpdate(id, { status: "failed", error: msg }, { new: true });
    audit({ admin: ctx.adminName, ip: ctx.ip, action: "AI TRỢ LÝ: LỖI", detail: `${doc.title} — ${msg}`.slice(0, 290) });
    return { ok: false, error: msg, action: toDTO(saved) };
  }
}

export async function rejectAction(id: string, ctx: ToolCtx) {
  if (!validId(id)) return { ok: false, error: "id không hợp lệ" };
  await connectDB();
  const doc: any = await AiAction.findOneAndUpdate({ _id: id, status: "draft", createdBy: ctx.adminName }, { status: "rejected" }, { new: true });
  if (!doc) return { ok: false, error: "Đề xuất không còn ở trạng thái chờ." };
  return { ok: true, action: toDTO(doc) };
}

export async function undoAction(id: string, ctx: ToolCtx): Promise<{ ok: boolean; action?: ActionDTO; error?: string }> {
  if (!validId(id)) return { ok: false, error: "id không hợp lệ" };
  await connectDB();
  const doc: any = await AiAction.findOneAndUpdate({ _id: id, status: "applied", createdBy: ctx.adminName, undo: { $ne: null } }, { status: "undone", undoneAt: new Date() }, { new: true });
  if (!doc) return { ok: false, error: "Không thể hoàn tác (chưa áp dụng, đã hoàn tác, hoặc việc này không hoàn tác được)." };
  try {
    for (const s of doc.undo.steps as UndoPlan["steps"]) {
      const r = await callApi(ctx, s.method, s.path, { json: s.json });
      if (!r.ok) throw new Error(apiError(r));
    }
    audit({ admin: ctx.adminName, ip: ctx.ip, action: "AI TRỢ LÝ: HOÀN TÁC", detail: doc.title });
    return { ok: true, action: toDTO(doc) };
  } catch (e) {
    const saved: any = await AiAction.findByIdAndUpdate(id, { status: "applied", undoneAt: null, error: `Hoàn tác lỗi: ${(e as Error).message}`.slice(0, 500) }, { new: true });
    return { ok: false, error: (e as Error).message, action: toDTO(saved) };
  }
}