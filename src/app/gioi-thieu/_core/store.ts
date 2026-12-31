/**
 * Trạng thái tương tác dùng chung giữa phần HTML (danh sách, nút, thẻ) và cảnh 3D.
 * Chỉ là một đối tượng thường: HTML ghi vào, cảnh 3D đọc ở mỗi khung hình (không gây render lại React).
 */
export const ui = {
  fac: 0,     // cơ sở đang xem
  dep: -1,    // Phó Chánh án đang trỏ tới (-1: không)
  court: -1,  // tòa chuyên trách đang trỏ tới
  chief: false,
  docs: [] as string[],  // tên ngắn của từng giấy tờ (cùng thứ tự với done): cảnh 3D in lên tờ giấy và phiếu tự kiểm tra
  done: [] as boolean[], // giấy tờ nộp hồ sơ đã đánh dấu (theo thứ tự danh sách): cảnh 3D cuối trang đọc để cho tờ giấy bay vào bìa
};
