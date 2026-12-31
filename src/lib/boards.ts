export type Person = { honorific: string; name: string; role: string; photo: string; qr?: string; phone?: string; email?: string; address?: string; link?: string };
export type Office = { label: string; address: string; photo: string; mapQuery?: string; note?: string };
export type Area = { title: string; items: string };
export type Form = { title: string; note: string; link: string };
export type Board = { forms?: Form[]; theme: "blue" | "yellow" | "red"; seconds: number; title: string; people?: Person[]; offices?: Office[]; hours?: string; areas?: Area[]; since?: string; intro?: string; outro?: string };
export const BOARD_LABELS: Record<string, string> = { "hoa-giai-vien": "Hòa giải viên", "thong-tin-toa-an": "Thông tin Tòa án", "bieu-mau": "Biểu mẫu" };
export const isBoard = (k: string) => Object.prototype.hasOwnProperty.call(BOARD_LABELS, k);
/** Biểu tượng đúng ý nghĩa cho các bảng: bắt tay = hòa giải, tòa nhà cột = tòa án. */
export const BOARD_ICONS: Record<string, string> = { "hoa-giai-vien": "handshake", "thong-tin-toa-an": "bank", "bieu-mau": "files" };
/** Bảng còn để icon mặc định "news" thì dùng icon riêng ở trên; quản trị đã chọn icon khác thì giữ nguyên. */
export const boardIcon = (key: string, icon?: string) => (isBoard(key) && (!icon || icon === "news") ? BOARD_ICONS[key] : icon || "news");

const TP = "Nguyên Thẩm phán Tòa án nhân dân ";
const HCM = TP + "TP. Hồ Chí Minh";
const LS = "Luật sư";
const people = ([
  ["Bà","Trương Quế Phượng",HCM],["Ông","Nguyễn Đăng Khoa",LS],["Ông","Nguyễn Trọng Hào",LS],
  ["Ông","Bùi Văn Trí",HCM],["Bà","Nguyễn Thị Thảo Châu","Chuyên viên tư vấn pháp lý"],["Ông","Đặng Tấn Phát",TP+"huyện Tuy Đức, tỉnh Đắk Nông"],
  ["Ông","Hoàng Việt Trung",TP+"Quận 1"],["Bà","Lê Thị Kim Lệ","Công tác tại Đảng ủy Phường 6, Quận 4"],["Bà","Lê Thị Lệ Duyên","Nguyên Chi cục trưởng Chi cục Thi hành án dân sự cấp quận"],
  ["Bà","Lê Thị Tình","Công tác Viện kiểm sát nhân dân Thành phố Hồ Chí Minh"],["Bà","Nguyễn Thị Đông Nguyệt","Giáo viên Trường BDHD Quận 4"],["Ông","Đỗ Ngọc Thanh",LS],
  ["Ông","Nguyễn Chí Sang",HCM],["Bà","Đinh Kim Hoàng","Nguyên Giám đốc Trung tâm Giáo dục thường xuyên Quận 4"],["Bà","Nguyễn Thị Kim Thu","Nguyên Kiểm sát viên trung cấp Viện kiểm sát nhân dân Thành phố Hồ Chí Minh"],
  ["Ông","Trần Mạnh Tung",TP+"Quận 6"],["Ông","Đặng Văn An","Nguyên Hiệu trưởng Trường Tiểu học Nguyễn Trường Tộ, Quận 4"],["Bà","Nguyễn Thị Khoa","Nguyên Chấp hành viên Chi cục Thi hành án dân sự huyện Nhà Bè và quận Bình Thạnh"],
  ["Ông","Đào Nhật Quang","Phó Giám đốc Công ty Luật hợp danh MP, nguyên Hội viên Hội Luật gia Quận 3"],["Bà","Nguyễn Thị Trinh",HCM],["Bà","Lê Thị Hằng",TP+"Quận 4"],
  ["Bà","Phan Ngọc Hạnh","Nguyên Phó Chánh Văn phòng Hội đồng nhân dân và Ủy ban nhân dân Quận 3"],["Bà","Trần Thị Phương Dung","Nguyên Kiểm sát viên Viện kiểm sát nhân dân quận Phú Nhuận"],["Ông","Nguyễn Văn Đình",TP+"Quận 10"],
  ["Bà","Nguyễn Thị Luyến",LS],["Ông","Nguyễn Trung Tín",LS],["Ông","Nguyễn Hồng Ân",HCM],
] as string[][]).map(([honorific, name, role]) => ({ honorific, name, role, photo: "" }));

export const DEFAULT_BOARDS: Record<string, Board> = {
  "hoa-giai-vien": { theme: "blue", seconds: 15, title: "Danh sách Hòa giải viên", people },
  "bieu-mau": {
    theme: "red", seconds: 20, title: "Tòa án nhân dân khu vực 1 - Thành phố Hồ Chí Minh",
    intro: "Bảng thông tin các biểu mẫu tố tụng thông dụng cho người dân",
    outro: "Quét mã QR để xem và tải đơn. Mẫu đơn in sẵn kèm hướng dẫn có tại Tòa án.",
    forms: [
      { title: "Đơn khởi kiện vụ án về tranh chấp ly hôn", note: "Áp dụng cho trường hợp vợ hoặc chồng đơn phương nộp đơn ly hôn", link: "https://qr.me-qr.com/VX4MpsdD" },
      { title: "Đơn yêu cầu công nhận thuận tình ly hôn", note: "Áp dụng cho trường hợp vợ chồng thuận tình ly hôn và cùng ký đơn", link: "https://qr.me-qr.com/Wrj3IWus" },
      { title: "Đơn khởi kiện vụ án dân sự", note: "Áp dụng chung cho các vụ án dân sự, kinh doanh thương mại, lao động, hôn nhân gia đình", link: "https://qr.me-qr.com/HqQ36Sgj" },
      { title: "Đơn khởi kiện vụ án hành chính", note: "", link: "https://qr.me-qr.com/KkGdFoP8" },
      { title: "Đơn yêu cầu giải quyết việc dân sự", note: "", link: "https://qr.me-qr.com/L4lX0Vki" },
      { title: "Đơn kháng cáo", note: "", link: "https://qr.me-qr.com/cO5Gv3Ez" },
    ],
  },
  "thong-tin-toa-an": {
    theme: "yellow", seconds: 20, title: "Tòa án nhân dân khu vực 1 - Thành phố Hồ Chí Minh",
    offices: [
      { label: "Trụ sở chính", address: "Số 6 đường Lý Tự Trọng, phường Sài Gòn, Thành phố Hồ Chí Minh", photo: "", note: "Địa chỉ trụ sở của Tòa án nhân dân Quận 1 trước sáp nhập", mapQuery: "Tòa án nhân dân Quận 1, 4 Lý Tự Trọng, Bến Nghé, Quận 1, Hồ Chí Minh" },
      { label: "Cơ sở 1", address: "Số 139 đường Nguyễn Đình Chiểu, phường Xuân Hòa, Thành phố Hồ Chí Minh", photo: "", note: "Địa chỉ trụ sở của Tòa án nhân dân Quận 3 trước sáp nhập", mapQuery: "Tòa án nhân dân Quận 3, 139 Nguyễn Đình Chiểu, Võ Thị Sáu, Quận 3, Hồ Chí Minh" },
      { label: "Cơ sở 2", address: "Số 22/1 đường Hoàng Diệu, phường Xóm Chiếu, Thành phố Hồ Chí Minh", photo: "", note: "Địa chỉ trụ sở của Tòa án nhân dân Quận 4 trước sáp nhập", mapQuery: "Tòa án nhân dân Quận 4, 22/1 Hoàng Diệu, Quận 4, Hồ Chí Minh" },
    ],
    hours: "Sáng: 07:30 - 11:30 · Chiều: 13:00 - 17:00 · Thứ Hai đến thứ Sáu (trừ ngày nghỉ, lễ)",
    since: "Kể từ ngày 01/7/2025",
    intro: "Thực hiện Nghị quyết số 81/2025/UBTVQH15 ngày 27/6/2025 của Uỷ ban Thường vụ Quốc hội về thành lập Tòa án nhân dân cấp tỉnh, Tòa án nhân dân khu vực; quy định phạm vi, thẩm quyền theo lãnh thổ của Tòa án nhân dân cấp tỉnh, Tòa án nhân dân khu vực.\nTòa án nhân dân khu vực 1 – Thành phố Hồ Chí Minh (sau sáp nhập) thông báo Trụ sở chính, Cơ sở 1, Cơ sở 2, phạm vi thẩm quyền theo lãnh thổ, kế thừa quyền, nghĩa vụ, trách nhiệm của Tòa án nhân dân Quận 1, Tòa án nhân dân Quận 3 và Tòa án nhân dân Quận 4, cụ thể như sau:",
    outro: "Trân trọng thông báo đến toàn thể Nhân dân, các cơ quan, đơn vị, doanh nghiệp và các tổ chức được biết để liên hệ công tác.",
    areas: [
      { title: "Phạm vi thẩm quyền theo lãnh thổ (10 phường)", items: "Sài Gòn, Tân Định, Bến Thành, Cầu Ông Lãnh, Bàn Cờ, Xuân Hòa, Nhiêu Lộc, Xóm Chiếu, Khánh Hội, Vĩnh Hội" },
      { title: "Phạm vi thẩm quyền theo lãnh thổ đối với vụ việc phá sản (9 tỉnh, thành phố)", items: "TP. Cần Thơ, TP. Hồ Chí Minh, An Giang, Cà Mau, Đồng Nai, Đồng Tháp, Lâm Đồng, Tây Ninh, Vĩnh Long" },
      { title: "Phạm vi thẩm quyền theo lãnh thổ đối với vụ việc dân sự, kinh doanh, thương mại, vụ án hành chính về sở hữu trí tuệ, chuyển giao công nghệ (14 tỉnh, thành phố)", items: "TP. Cần Thơ, TP. Đà Nẵng, TP. Hồ Chí Minh, An Giang, Cà Mau, Đắk Lắk, Đồng Nai, Đồng Tháp, Gia Lai, Khánh Hòa, Lâm Đồng, Quảng Ngãi, Tây Ninh, Vĩnh Long" },
    ],
  },
};