/* eslint-disable @typescript-eslint/no-explicit-any */
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import { rateLimit, tooMany } from "@/lib/rateLimit";
import AiConversation from "@/models/AiConversation";
import AiAction from "@/models/AiAction";
import { callClaude, AiConfigError, providerName, type Msg } from "@/lib/ai/anthropic";
import { TOOL_DEFS, executeTool, type ActionDTO } from "@/lib/ai/tools";
import { loadAtt, toModelContent } from "@/lib/ai/files";
import { systemPrompt } from "@/lib/ai/prompt";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_STEPS = 10; // số vòng "AI → công cụ → AI" tối đa cho một lượt
const MAX_HISTORY = 24; // số tin gần nhất đưa lại cho AI
const MAX_FILES = 8;

const LABEL: Record<string, string> = {
  list_sections: "Đang xem các chuyên mục",
  list_postings: "Đang xem các bài niêm yết",
  list_ticker: "Đang xem băng chữ chạy",
  list_bulletin_categories: "Đang xem danh mục bản tin",
  list_bulletin_cards: "Đang xem các card bản tin",
  list_case_categories: "Đang xem loại án",
  search_hearings: "Đang tra lịch xét xử",
  get_overview: "Đang xem số liệu tổng quan",
  read_audit_log: "Đang đọc nhật ký quản trị",
  preview_hearing_import: "Đang đọc thử file Excel",
  import_hearings_from_rows: "Đang kiểm tra và soạn đề xuất nhập lịch xét xử",
  import_hearings_from_attachment: "Đang kiểm tra và soạn đề xuất nhập file Excel",
};
const statusOf = (name: string) => LABEL[name] || "Đang soạn đề xuất";

const OVERVIEW_LABEL: Record<string, string> = {
  homNay: "Hôm nay",
  lichXetXuHomNay: "Lịch xét xử hôm nay",
  lichXetXu7NgayToi: "Lịch xét xử 7 ngày tới",
  phienHoanTuHomNayTroDi: "Phiên hoãn từ hôm nay trở đi",
  baiNiemYetDangHien: "Bài niêm yết đang hiện",
  cardBanTinDangHien: "Card bản tin đang hiện",
  dongBangChuChay: "Dòng băng chữ chạy đang hiện",
};

/** Khi AI trả về rỗng dù đã tra được dữ liệu: hiện thẳng dữ liệu thô để người dùng vẫn có câu trả lời. */
function rawFallback(reads: { name: string; text: string }[]): string {
  const parts = ["AI không diễn đạt được câu trả lời, nên mình hiện thẳng dữ liệu vừa tra được:"];
  for (const r of reads.slice(-3)) {
    let v: any = null;
    try {
      v = JSON.parse(r.text.replace(/…\(đã cắt bớt\)$/, ""));
    } catch {
      /* không phải JSON */
    }
    if (v && !Array.isArray(v) && typeof v === "object") parts.push(...Object.entries(v).map(([k, x]) => `- ${OVERVIEW_LABEL[k] || k}: ${typeof x === "object" ? JSON.stringify(x) : x}`));
    else if (Array.isArray(v)) parts.push(`${r.name}: ${v.length} mục`, ...v.slice(0, 10).map((x) => `- ${JSON.stringify(x).slice(0, 200)}`));
    else parts.push(r.text.slice(0, 600));
  }
  return parts.join("\n");
}

/** Gộp các tin liên tiếp cùng vai trò (khi một lượt trước bị lỗi) để đúng định dạng xen kẽ user/assistant. */
function normalizeHistory(list: Msg[]): Msg[] {
  const out: Msg[] = [];
  for (const m of list) {
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content = `${last.content}\n${m.content}`;
    else out.push({ ...m });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

export async function POST(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  if (process.env.AI_ENABLED === "false") return Response.json({ error: "Trợ lý AI đang tắt (AI_ENABLED=false)." }, { status: 503 });
  const lim = await rateLimit(`ai-chat:${who.name}`, 40, 10 * 60_000);
  if (!lim.ok) return tooMany(lim.retryAfter, "Bạn gửi quá nhiều yêu cầu cho AI. Vui lòng đợi một lúc.");

  const body = await req.json().catch(() => null);
  const message = String(body?.message || "").trim().slice(0, 6000);
  const attachmentIds: string[] = (Array.isArray(body?.attachmentIds) ? body.attachmentIds : []).map(String).slice(0, MAX_FILES);
  if (!message && !attachmentIds.length) return Response.json({ error: "Hãy nhập nội dung hoặc đính kèm tệp." }, { status: 400 });

  await connectDB();
  let conv: any = null;
  if (body?.conversationId && mongoose.isValidObjectId(body.conversationId)) conv = await AiConversation.findOne({ _id: body.conversationId, owner: who.name });
  if (!conv) conv = await AiConversation.create({ owner: who.name, title: (message || "Gửi tệp").slice(0, 60), messages: [] });
  const convId = String(conv._id);

  const ctx = { cookie: req.headers.get("cookie") || "", adminName: who.name, ip: who.ip, forwardedFor: req.headers.get("x-forwarded-for") || "", conversationId: convId };
  const maxActions = Math.max(1, Number(process.env.AI_MAX_ACTIONS) || 15);

  const stream = new ReadableStream({
    async start(controller) {
      const enc = new TextEncoder();
      const send = (o: object) => {
        try {
          controller.enqueue(enc.encode(JSON.stringify(o) + "\n"));
        } catch {
          /* client đã đóng kết nối */
        }
      };
      try {
        /* ---- lịch sử: chỉ chữ, kèm trạng thái các đề xuất trước đó ---- */
        const prior: any[] = conv.messages.slice(-MAX_HISTORY);
        const actIds = prior.flatMap((m) => m.actionIds || []);
        const acts: any[] = actIds.length ? await AiAction.find({ _id: { $in: actIds } }).select("title status").lean() : [];
        const actMap = new Map(acts.map((a) => [String(a._id), a]));
        const VN: Record<string, string> = { draft: "chưa duyệt", applied: "ĐÃ áp dụng", rejected: "đã bỏ qua", undone: "đã hoàn tác", failed: "áp dụng bị lỗi" };
        const history: Msg[] = normalizeHistory(
          prior.map((m) => {
            let t: string = m.text || "";
            if (m.role === "user" && m.files?.length) t += `\n[đã gửi tệp: ${m.files.join(", ")}]`;
            const notes = (m.actionIds || []).map((x: any) => actMap.get(String(x))).filter(Boolean).map((a: any) => `• ${a.title} — ${VN[a.status] || a.status}`);
            if (notes.length) t += `\n[Các đề xuất đã tạo]\n${notes.join("\n")}`;
            return { role: m.role, content: t || "(trống)" } as Msg;
          }),
        );

        /* ---- lượt hiện tại: chữ + nội dung các tệp ---- */
        const blocks: any[] = [];
        const names: string[] = [];
        if (attachmentIds.length) send({ type: "status", text: "Đang đọc các tệp bạn gửi…" });
        for (const id of attachmentIds) {
          const a = await loadAtt(id, who.name);
          if (!a) {
            blocks.push({ type: "text", text: `[Tệp attachmentId=${id} không còn (hết 24 giờ lưu tạm). Hãy bảo người dùng gửi lại.]` });
            continue;
          }
          names.push(a.att.name);
          blocks.push(...(await toModelContent(a.att, a.file)));
        }
        blocks.push({ type: "text", text: message || "Hãy xem các tệp tôi vừa gửi và cho tôi biết có thể làm gì." });

        const messages: Msg[] = [...history, { role: "user", content: blocks }];
        const system = systemPrompt(who.name, new Date());
        const actions: ActionDTO[] = [];
        let finalText = "";
        const reads: { name: string; text: string }[] = []; // kết quả các công cụ đọc, để dự phòng khi AI trả rỗng
        const trace: string[] = []; // dấu vết từng vòng, để chẩn đoán
        let nudges = 0;

        for (let step = 0; step < MAX_STEPS; step += 1) {
          if (req.signal.aborted) return;
          send({ type: "status", text: step === 0 ? "Đang suy nghĩ…" : "Đang xem xét kết quả…" });
          const res = await callClaude({ system, messages, tools: TOOL_DEFS });
          const content: any[] = Array.isArray(res.content) ? res.content : [];
          const text = content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
          if (text) {
            finalText += (finalText ? "\n\n" : "") + text;
            send({ type: "text", text });
          }
          const uses = content.filter((b) => b.type === "tool_use");
          trace.push(`${step}:${res.stop_reason || "?"}/${uses.map((u) => u.name).join("+") || "không-công-cụ"}/${text ? "có-chữ" : "rỗng"}`);
          // Một số mô hình (nhất là Gemini) đôi khi trả RỖNG sau khi nhận kết quả công cụ: nhắc lại tối đa 2 lần
          if (!uses.length && !text && res.stop_reason !== "max_tokens" && nudges < 2 && step < MAX_STEPS - 1) {
            nudges += 1;
            send({ type: "status", text: "Đang yêu cầu AI trình bày lại…" });
            const last = messages[messages.length - 1];
            const hint = { type: "text", text: "Hãy trả lời người dùng bằng tiếng Việt, ngắn gọn, dựa trên các kết quả công cụ ở trên (hoặc hỏi lại nếu thiếu thông tin)." };
            last.content = Array.isArray(last.content) ? [...last.content, hint] : [{ type: "text", text: String(last.content) }, hint];
            continue;
          }
          if (res.stop_reason !== "tool_use" || !uses.length) {
            if (res.stop_reason === "max_tokens") {
              const n = "\n\n(Câu trả lời bị cắt vì quá dài. Hãy yêu cầu tôi làm từng phần nhỏ hơn.)";
              finalText += n;
              send({ type: "text", text: n });
            }
            break;
          }
          messages.push({ role: "assistant", content });
          const results: any[] = [];
          for (const u of uses) {
            send({ type: "status", text: statusOf(u.name) + "…" });
            if (actions.length >= maxActions && !/^(list_|get_|search_|read_|preview_)/.test(u.name)) {
              results.push({ type: "tool_result", tool_use_id: u.id, content: `Đã đạt giới hạn ${maxActions} đề xuất cho một lượt. Hãy báo người dùng duyệt trước rồi yêu cầu tiếp.`, is_error: true });
              continue;
            }
            const out = await executeTool(u.name, u.input, ctx);
            if (!out.action && !out.isError && /^(list_|get_|search_|read_|preview_)/.test(u.name)) reads.push({ name: u.name, text: out.text });
            if (out.action) {
              actions.push(out.action);
              send({ type: "action", action: out.action });
            }
            results.push({ type: "tool_result", tool_use_id: u.id, content: out.text, ...(out.isError ? { is_error: true } : {}) });
          }
          messages.push({ role: "user", content: results });
          if (step === MAX_STEPS - 1) {
            const n = "\n\n(Tôi dừng ở đây vì đã làm khá nhiều bước. Bạn xem các đề xuất rồi nhắn tiếp nhé.)";
            finalText += n;
            send({ type: "text", text: n });
          }
        }

        if (!finalText && !actions.length) {
          console.error("[AI] Trả lời rỗng", { provider: providerName(), model: process.env.AI_MODEL, trace });
          finalText = reads.length
            ? rawFallback(reads)
            : "AI không trả về nội dung nào (không phải lỗi mạng). Bạn thử gửi lại; nếu vẫn vậy hãy đổi AI_MODEL sang model khác hoặc xem log máy chủ dòng \"[AI] Trả lời rỗng\"." +
              (process.env.AI_DEBUG === "true" ? `\n\n[Chẩn đoán] nhà cung cấp=${providerName()} · vòng: ${trace.join(" | ")}` : "");
          send({ type: "text", text: finalText });
        }

        conv.messages.push({ role: "user", text: message, files: names, actionIds: [], at: new Date() });
        conv.messages.push({ role: "assistant", text: finalText, files: [], actionIds: actions.map((a) => new mongoose.Types.ObjectId(a.id)), at: new Date() });
        if (conv.messages.length > 80) conv.messages = conv.messages.slice(-80);
        await conv.save();
        send({ type: "done", conversationId: convId, title: conv.title });
      } catch (e) {
        const msg = e instanceof AiConfigError ? e.message : (e as Error).message || "Có lỗi khi gọi AI.";
        send({ type: "error", message: msg });
      } finally {
        try {
          controller.close();
        } catch {
          /* đã đóng */
        }
      }
    },
  });

  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no" } });
}