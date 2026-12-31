/* eslint-disable @typescript-eslint/no-explicit-any */
import { AiConfigError, type CallOpts, type Msg } from "./types";

/**
 * Bộ chuyển đổi sang API "kiểu OpenAI" (Chat Completions). Phần còn lại của hệ thống nói "ngôn ngữ Anthropic"
 * (khối text / image / tool_use / tool_result): file này dịch sang định dạng OpenAI khi gửi đi và dịch ngược khi nhận về,
 * nên chat/route.ts, tools.ts, files.ts không phải sửa gì.
 *
 * Dùng được với: OpenAI, Google Gemini (AI Studio), OpenRouter, Azure, Ollama… (mọi dịch vụ tương thích OpenAI).
 *
 * Biến môi trường:
 *   OPENAI_API_KEY    (bắt buộc)  khóa của nhà cung cấp (OpenAI: platform.openai.com · Gemini: aistudio.google.com/api-keys)
 *   OPENAI_BASE_URL   (tùy chọn)  mặc định https://api.openai.com
 *                                 Gemini: https://generativelanguage.googleapis.com/v1beta/openai
 *   AI_MODEL          (nên đặt)   mặc định: gpt-4.1 (OpenAI) hoặc gemini-2.5-flash (Gemini). Phải đọc được ảnh + gọi hàm
 *   AI_SEND_PDF=true  (tùy chọn)  ép gửi PDF trực tiếp cho nhà cung cấp không phải OpenAI (mặc định: không gửi, bảo gửi ảnh chụp)
 */
const baseUrl = () => (process.env.OPENAI_BASE_URL || "https://api.openai.com").trim().replace(/\/+$/, "");
const isOpenAI = () => /^https:\/\/api\.openai\.com(\/|$)/.test(baseUrl());
const isGemini = () => baseUrl().includes("generativelanguage.googleapis.com");
const model = () => process.env.AI_MODEL || (isGemini() ? "gemini-2.5-flash" : "gpt-4.1");
// Có sẵn phần phiên bản (/v1, /v1beta/openai…) thì chỉ thêm /chat/completions; chưa có thì thêm /v1 (kiểu OpenAI)
const endpoint = () => {
  const b = baseUrl();
  return /\/v\d+[a-z]*(\/|$)/.test(b) ? `${b}/chat/completions` : `${b}/v1/chat/completions`;
};

const dataUrl = (b: any) => `data:${b.source.media_type};base64,${b.source.data}`;

function part(b: any, strict: boolean): any | null {
  if (b.type === "text") return { type: "text", text: b.text };
  if (b.type === "image") return { type: "image_url", image_url: strict ? { url: dataUrl(b), detail: "high" } : { url: dataUrl(b) } };
  if (b.type === "document") {
    if (strict || process.env.AI_SEND_PDF === "true") return { type: "file", file: { filename: "tai-lieu.pdf", file_data: dataUrl(b) } };
    return { type: "text", text: "[Có một tệp PDF nhưng nhà cung cấp AI đang dùng không nhận PDF trực tiếp. Hãy bảo người dùng chụp từng trang PDF thành ảnh rồi gửi lại.]" };
  }
  return null;
}

export function toOpenAIMessages(system: string, messages: Msg[], strict = isOpenAI()): any[] {
  const out: any[] = [{ role: "system", content: system }];
  const names = new Map<string, string>(); // id lời gọi → tên công cụ (một số dịch vụ đòi `name` trong tin nhắn tool)
  for (const m of messages) {
    if (typeof m.content === "string") {
      out.push({ role: m.role, content: m.content });
      continue;
    }
    const blocks: any[] = Array.isArray(m.content) ? m.content : [];
    if (m.role === "assistant") {
      const text = blocks.filter((b) => b.type === "text").map((b) => b.text).join("\n");
      const calls = blocks
        .filter((b) => b.type === "tool_use")
        .map((b) => {
          names.set(b.id, b.name);
          return {
            id: b.id,
            type: "function",
            function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) },
            // Gemini 3 yêu cầu gửi lại "chữ ký suy nghĩ" nằm trong extra_content: giữ nguyên để không bị lỗi ở vòng sau
            ...(b._extra ? { extra_content: b._extra } : {}),
          };
        });
      out.push({ role: "assistant", content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
    } else {
      // kết quả công cụ phải đi ngay sau tin "assistant" có tool_calls
      for (const r of blocks.filter((b) => b.type === "tool_result")) {
        out.push({
          role: "tool",
          tool_call_id: r.tool_use_id,
          ...(strict ? {} : { name: names.get(r.tool_use_id) || "tool" }),
          content: typeof r.content === "string" ? r.content : JSON.stringify(r.content),
        });
      }
      const parts = blocks.filter((b) => b.type !== "tool_result").map((b) => part(b, strict)).filter(Boolean);
      if (parts.length) out.push({ role: "user", content: parts });
    }
  }
  return out;
}

export function fromOpenAIResponse(j: any): any {
  const choice = j?.choices?.[0];
  const msg = choice?.message || {};
  const content: any[] = [];
  if (typeof msg.content === "string" && msg.content.trim()) content.push({ type: "text", text: msg.content });
  for (const c of msg.tool_calls || []) {
    let input: any = {};
    try {
      input = JSON.parse(c.function?.arguments || "{}");
    } catch {
      input = {};
    }
    content.push({ type: "tool_use", id: c.id || `call_${Math.random().toString(36).slice(2, 10)}`, name: c.function?.name, input, ...(c.extra_content ? { _extra: c.extra_content } : {}) });
  }
  const fr = choice?.finish_reason;
  const stop_reason = msg.tool_calls?.length ? "tool_use" : fr === "length" ? "max_tokens" : "end_turn";
  if (msg.refusal && !content.length) content.push({ type: "text", text: String(msg.refusal) });
  return { content, stop_reason };
}

export async function callOpenAI(opts: CallOpts): Promise<any> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new AiConfigError("Chưa cấu hình OPENAI_API_KEY trong file .env của máy chủ.");
  const strict = isOpenAI();
  const maxTokens = opts.maxTokens ?? 4096;
  const body = JSON.stringify({
    model: model(),
    ...(strict ? { max_completion_tokens: maxTokens } : { max_tokens: maxTokens }),
    messages: toOpenAIMessages(opts.system, opts.messages, strict),
    tools: opts.tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.input_schema } })),
    tool_choice: "auto",
  });

  let lastErr = "";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 150_000);
    try {
      const r = await fetch(endpoint(), { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body, signal: ctrl.signal });
      if (r.ok) return fromOpenAIResponse(await r.json());
      const raw: any = await r.json().catch(() => ({}));
      const j: any = Array.isArray(raw) ? raw[0] : raw; // Gemini đôi khi trả lỗi dạng mảng
      const code = String(j?.error?.code || j?.error?.type || "");
      lastErr = String(j?.error?.message || `HTTP ${r.status}`);
      if (r.status === 401) throw new AiConfigError("Khóa OPENAI_API_KEY không hợp lệ (hoặc đã bị thu hồi).");
      if (code === "insufficient_quota") throw new AiConfigError("Tài khoản OpenAI API đã hết tiền hoặc chưa nạp credit. Gói ChatGPT Plus KHÔNG tính cho API: hãy nạp ở platform.openai.com → Billing.");
      if (r.status === 403) throw new AiConfigError(`Nhà cung cấp từ chối quyền truy cập: ${lastErr}`);
      if (r.status === 404) throw new AiConfigError(`Model "${model()}" không tồn tại hoặc khóa chưa được dùng. Đổi AI_MODEL trong .env.`);
      if (r.status === 400 || r.status === 413 || r.status === 422) throw new Error(`AI từ chối yêu cầu: ${lastErr}`);
      if (r.status === 429) lastErr = `Vượt hạn mức/tốc độ của khóa (${lastErr.slice(0, 160)}). Đợi một lúc, hoặc bật thanh toán để nâng hạn mức.`;
      // 429 (quá tốc độ) / 5xx: thử lại
    } catch (e) {
      if (e instanceof AiConfigError || (e as Error).message.startsWith("AI từ chối")) throw e;
      lastErr = (e as Error).name === "AbortError" ? "AI phản hồi quá lâu." : "Không kết nối được tới dịch vụ AI (kiểm tra mạng/proxy của máy chủ).";
    } finally {
      clearTimeout(timer);
    }
    await new Promise((res) => setTimeout(res, 2000 * (attempt + 1)));
  }
  throw new Error(lastErr || "Dịch vụ AI đang bận, thử lại sau.");
}