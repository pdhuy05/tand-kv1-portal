/* eslint-disable @typescript-eslint/no-explicit-any */
import { AiConfigError, type CallOpts, type Msg } from "./types";
import { callOpenAI } from "./openai";

export { AiConfigError };
export type { Msg };

/**
 * Điểm gọi AI duy nhất của hệ thống. Chọn nhà cung cấp bằng biến môi trường:
 *   AI_PROVIDER=openai | anthropic     (bỏ trống = tự chọn: có ANTHROPIC_API_KEY thì dùng Anthropic, không thì OPENAI_API_KEY → OpenAI)
 *
 * Anthropic:  ANTHROPIC_API_KEY (bắt buộc) · AI_MODEL (mặc định claude-sonnet-5-5) · ANTHROPIC_BASE_URL (tùy chọn)
 * OpenAI:     OPENAI_API_KEY (bắt buộc) · AI_MODEL (mặc định gpt-4.1) · OPENAI_BASE_URL (tùy chọn). Xem openai.ts
 */
export function providerName(): "anthropic" | "openai" {
  const p = (process.env.AI_PROVIDER || "").trim().toLowerCase();
  if (p === "openai") return "openai";
  if (p === "anthropic") return "anthropic";
  return !process.env.ANTHROPIC_API_KEY && process.env.OPENAI_API_KEY ? "openai" : "anthropic";
}

export async function callClaude(opts: CallOpts): Promise<any> {
  return providerName() === "openai" ? callOpenAI(opts) : callAnthropic(opts);
}

async function callAnthropic(opts: CallOpts): Promise<any> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new AiConfigError("Chưa cấu hình ANTHROPIC_API_KEY trong file .env của máy chủ.");
  const url = `${(process.env.ANTHROPIC_BASE_URL || "https://api.anthropic.com").replace(/\/$/, "")}/v1/messages`;
  const body = JSON.stringify({
    model: process.env.AI_MODEL || "claude-sonnet-5-5",
    max_tokens: opts.maxTokens ?? 4096,
    system: [{ type: "text", text: opts.system, cache_control: { type: "ephemeral" } }],
    tools: opts.tools,
    messages: opts.messages,
  });

  let lastErr = "";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 150_000);
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
        body,
        signal: ctrl.signal,
      });
      if (r.ok) return await r.json();
      const j: any = await r.json().catch(() => ({}));
      lastErr = String(j?.error?.message || `HTTP ${r.status}`);
      if (r.status === 401 || r.status === 403) throw new AiConfigError("Khóa ANTHROPIC_API_KEY không hợp lệ hoặc không có quyền.");
      if (r.status === 400 || r.status === 404 || r.status === 413) throw new Error(`AI từ chối yêu cầu: ${lastErr}`);
      // 429 / 5xx / 529 (quá tải): thử lại
    } catch (e) {
      if (e instanceof AiConfigError || (e as Error).message.startsWith("AI từ chối")) throw e;
      lastErr = (e as Error).name === "AbortError" ? "AI phản hồi quá lâu." : "Không kết nối được tới dịch vụ AI (kiểm tra mạng/proxy của máy chủ).";
    } finally {
      clearTimeout(timer);
    }
    await new Promise((res) => setTimeout(res, 1200 * (attempt + 1)));
  }
  throw new Error(lastErr || "Dịch vụ AI đang bận, thử lại sau.");
}