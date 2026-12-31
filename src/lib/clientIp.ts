import net from "net";

/**
 * Địa chỉ IP của người gọi, lấy theo cách KHÔNG tin header thô.
 *
 * Header x-forwarded-for do người gửi tự điền được: nếu lấy phần tử đầu tiên, kẻ tấn công chỉ cần đổi giá trị
 * mỗi lần gửi là qua mặt mọi bộ giới hạn. Mỗi proxy đứng trước ứng dụng chỉ NỐI THÊM IP nó thấy vào cuối danh sách,
 * nên phần tử đáng tin là phần tử tính từ CUỐI, đúng bằng số proxy của bạn.
 *
 * Cấu hình trong .env (chọn theo cách bạn triển khai):
 *   TRUSTED_PROXY_HOPS=1       (mặc định) có đúng 1 proxy tin cậy đứng trước (nginx, Caddy, Vercel…).
 *   TRUSTED_PROXY_HOPS=2       có 2 lớp, vd Cloudflare → nginx → ứng dụng.
 *   TRUSTED_PROXY_HOPS=0       không có proxy nào: bỏ qua x-forwarded-for hoàn toàn (mọi người chung một nhóm, xem lưu ý dưới).
 *   TRUSTED_IP_HEADER=cf-connecting-ip   nếu nhà cung cấp luôn ghi IP thật vào một header riêng (Cloudflare: cf-connecting-ip),
 *                              header này được ưu tiên. CHỈ đặt khi mọi truy cập đều phải đi qua nhà cung cấp đó.
 *
 * Lưu ý: không xác định được IP thì trả về "unknown" và mọi người dùng chung một bộ đếm. Khi thấy giới hạn chặn nhầm
 * người dùng thật thì gần như chắc chắn TRUSTED_PROXY_HOPS đang đặt sai so với hạ tầng.
 */
export function clientIp(req: Request): string {
  const hdr = (process.env.TRUSTED_IP_HEADER || "").trim().toLowerCase();
  if (hdr) {
    const v = (req.headers.get(hdr) || "").trim();
    if (net.isIP(v)) return v;
  }
  const raw = process.env.TRUSTED_PROXY_HOPS;
  const parsed = raw === undefined || raw === "" ? 1 : Number(raw);
  const hops = Number.isInteger(parsed) && parsed >= 0 ? parsed : 1;
  const xf = req.headers.get("x-forwarded-for");
  if (hops > 0 && xf) {
    const parts = xf.split(",").map((p) => p.trim()).filter(Boolean);
    const ip = parts[parts.length - hops];
    if (ip && net.isIP(ip)) return ip;
  }
  return "unknown";
}