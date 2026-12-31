/**
 * Địa chỉ phát tệp của Bản tin.
 * Tệp tải lên nằm ở public/uploads/bulletin/<tên-duy-nhất>; thay vì để Next phục vụ thẳng (không đặt được tiêu đề lưu đệm,
 * và ở chế độ `next start` thì tệp mới tải lên sau khi build còn bị báo 404), ta cho chạy qua /api/media?f=<tên>.
 * Tuyến đó có lưu đệm lâu dài + hỗ trợ tua video (Range), nên TV mở lần sau là lấy từ bộ nhớ trình duyệt, không tải lại.
 * Giá trị lưu trong CSDL vẫn là /uploads/bulletin/... như cũ; chỉ khi hiển thị mới đổi qua hàm này.
 */
export function mediaUrl(u: string): string {
  const m = /^\/uploads\/bulletin\/([A-Za-z0-9._-]+)$/.exec(u || "");
  return m ? `/api/media?f=${m[1]}` : u;
}

/** Ngược lại với mediaUrl: /api/media?f=x → /uploads/bulletin/x (đường dẫn tĩnh cũ).
 *  Dùng làm dự phòng: nếu /api/media chưa có (chưa chép file route / chưa khởi động lại server) thì tự quay về đường dẫn cũ vẫn chạy được. */
export function legacyUrl(u: string): string {
  const m = /^\/api\/media\?f=([A-Za-z0-9._-]+)$/.exec(u || "");
  return m ? `/uploads/bulletin/${m[1]}` : u;
}