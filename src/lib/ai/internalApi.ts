/**
 * Gọi các API quản trị CÓ SẴN của dự án từ phía máy chủ (tự gọi lại chính mình qua localhost),
 * mang theo đúng phiên đăng nhập (cookie) của người đang dùng. Nhờ vậy mọi thao tác của AI đi qua
 * đúng cổng `authorize` (kiểm tra mật khẩu, khóa IP, nhật ký) và đúng bước kiểm tra dữ liệu như khi người dùng tự bấm.
 */
export type Ctx = {
  cookie: string; // cookie phiên đăng nhập của người đang dùng (AI gọi lại API quản trị bằng đúng phiên đó)
  adminName: string;
  ip: string;
  forwardedFor: string;
};

export type ApiResult = { ok: boolean; status: number; data: any };

const base = () => (process.env.AI_INTERNAL_BASE || `http://127.0.0.1:${process.env.PORT || 3000}`).replace(/\/$/, "");

export async function callApi(
  ctx: Ctx,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  opts: { json?: unknown; form?: FormData; raw?: { body: BodyInit; headers: Record<string, string> } } = {},
): Promise<ApiResult> {
  const headers: Record<string, string> = { "x-admin-key": "session", ...(ctx.cookie ? { cookie: ctx.cookie } : {}) };
  if (ctx.forwardedFor) headers["x-forwarded-for"] = ctx.forwardedFor;
  let body: BodyInit | undefined;
  if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(opts.json);
  } else if (opts.form) {
    body = opts.form; // fetch tự đặt Content-Type + boundary
  } else if (opts.raw) {
    Object.assign(headers, opts.raw.headers);
    body = opts.raw.body;
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 180_000);
  try {
    const r = await fetch(`${base()}${path}`, {
      method,
      headers,
      body,
      cache: "no-store",
      signal: ctrl.signal,
    });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data };
  } catch (e) {
    const msg = (e as Error).name === "AbortError" ? "Máy chủ xử lý quá lâu." : "Không gọi được API nội bộ (kiểm tra AI_INTERNAL_BASE/PORT).";
    return { ok: false, status: 0, data: { error: msg } };
  } finally {
    clearTimeout(timer);
  }
}

export const apiError = (r: ApiResult) => String(r.data?.error || `Lỗi ${r.status || "mạng"}`).slice(0, 300);