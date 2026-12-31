/* eslint-disable @typescript-eslint/no-explicit-any */
/** Lỗi cấu hình (thiếu/sai khóa, hết tiền…): báo thẳng cho người dùng, không thử lại. */
export class AiConfigError extends Error {}

/** Định dạng tin nhắn nội bộ (kiểu Anthropic: content là chuỗi hoặc danh sách khối text/image/document/tool_use/tool_result). */
export type Msg = { role: "user" | "assistant"; content: any };

export type CallOpts = { system: string; messages: Msg[]; tools: any[]; maxTokens?: number };