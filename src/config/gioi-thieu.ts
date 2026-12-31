// Toàn bộ nội dung trang "Giới thiệu" nằm ở đây. Sửa chữ tại đây, không cần đụng vào giao diện.
export const intro = {
  kicker: "Hồ sơ Tòa án · Ấn bản đặc biệt",
  // Mỗi phần tử là một dòng, không bao giờ bị ngắt giữa chừng (tránh chữ "1" rơi xuống dòng riêng)
  title: ["Tòa án nhân dân", "Khu vực 1"],
  sub: "Thành phố Hồ Chí Minh",
  lead:
    "Một trong 19 tòa án nhân dân khu vực tại TP. Hồ Chí Minh, hoạt động từ ngày 01/7/2025. Kế thừa toàn bộ quyền hạn, nghĩa vụ và trách nhiệm của TAND Quận 1, Quận 3 và Quận 4 — ba đơn vị xét xử từng hoạt động tại trung tâm thành phố.",
  stats: [
    { n: "19", l: "TAND khu vực tại TP.HCM" },
    { n: "10", l: "Phường thuộc địa bàn" },
    { n: "03", l: "Cơ sở tiếp nhận hồ sơ" },
    { n: "01/7/2025", l: "Ngày hoạt động chính thức" },
  ],
};

export const sites = [
  {
    tag: "Trụ sở chính", from: "TAND Quận 1", addr: "Số 4-6 Lý Tự Trọng, Phường Sài Gòn, TP. Hồ Chí Minh",
    old: "4 Lý Tự Trọng, P. Bến Nghé, Quận 1", wards: ["Sài Gòn", "Tân Định", "Bến Thành", "Cầu Ông Lãnh"],
    phone: "02838222722 · 0369151515", map: "https://maps.app.goo.gl/zmSAw4qXLGCgZnAT7",
    // Chuỗi tìm kiếm cho bản đồ nhúng (dùng địa chỉ Google nhận diện được). Lệch vị trí thì sửa chuỗi này.
    mapQuery: "Tòa án nhân dân Quận 1, 4 Lý Tự Trọng, Bến Nghé, Quận 1, Hồ Chí Minh",
    note: "Giờ làm việc: Thứ 2 – Thứ 6, 7h30–11h30 và 13h00–17h00 (nghỉ thứ 7, CN, ngày lễ).",
  },
  {
    tag: "Cơ sở 1", from: "TAND Quận 3", addr: "139 Nguyễn Đình Chiểu, Phường Xuân Hòa, TP. Hồ Chí Minh",
    old: "139 Nguyễn Đình Chiểu, P. Võ Thị Sáu, Quận 3", wards: ["Bàn Cờ", "Xuân Hòa", "Nhiêu Lộc"],
    phone: "Liên hệ trụ sở chính để được hướng dẫn",
    map: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("Tòa án nhân dân Quận 3, 139 Nguyễn Đình Chiểu, Quận 3, Hồ Chí Minh"),
    mapQuery: "Tòa án nhân dân Quận 3, 139 Nguyễn Đình Chiểu, Võ Thị Sáu, Quận 3, Hồ Chí Minh",
    note: "Tiếp nhận hồ sơ các vụ việc thuộc địa bàn Quận 3 cũ.",
  },
  {
    tag: "Cơ sở 2", from: "TAND Quận 4", addr: "22/1 Hoàng Diệu, Phường Xóm Chiếu, TP. Hồ Chí Minh",
    old: "22/1 Hoàng Diệu, P. 12, Quận 4", wards: ["Xóm Chiếu", "Khánh Hội", "Vĩnh Hội"],
    phone: "Liên hệ trụ sở chính để được hướng dẫn",
    map: "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent("Tòa án nhân dân Quận 4, 22/1 Hoàng Diệu, Quận 4, Hồ Chí Minh"),
    mapQuery: "Tòa án nhân dân Quận 4, 22/1 Hoàng Diệu, Quận 4, Hồ Chí Minh",
    note: "Tiếp nhận hồ sơ các vụ việc thuộc địa bàn Quận 4 cũ.",
  },
];

type Row3 = readonly [string, string, string];
type Row2 = readonly [string, string];

export const wardTable: Row3[] = [
  ["Sài Gòn", "Quận 1 cũ", "Bến Nghé, Nguyễn Thái Bình, Phạm Ngũ Lão, Cầu Kho, Nguyễn Cư Trinh, Cô Giang, Đa Kao (một phần)"],
  ["Tân Định", "Quận 1 cũ", "Tân Định, Đa Kao (một phần)"],
  ["Bến Thành", "Quận 1 cũ", "Bến Thành (giữ nguyên)"],
  ["Cầu Ông Lãnh", "Quận 1 cũ", "Cầu Ông Lãnh (giữ nguyên)"],
  ["Bàn Cờ", "Quận 3 cũ", "Phường 1, 2, 3, 5 và một phần Phường 4"],
  ["Xuân Hòa", "Quận 3 cũ", "Phường Võ Thị Sáu và phần còn lại Phường 4"],
  ["Nhiêu Lộc", "Quận 3 cũ", "Phường 9, 11, 12, 14"],
  ["Xóm Chiếu", "Quận 4 cũ", "Phường 1, 2, 3, 4, 5, 6"],
  ["Khánh Hội", "Quận 4 cũ", "Phường 7, 8, 9, 10, 13, 14, 15"],
  ["Vĩnh Hội", "Quận 4 cũ", "Phường 16, 18"],
];

export const timeline: Row3[] = [
  ["Trước 01/7/2025", "Ba tòa án quận trung tâm", "TAND Quận 1, Quận 3, Quận 4 xét xử sơ thẩm trong phạm vi địa giới từng quận."],
  ["16/6/2025", "Nghị quyết 1685/NQ-UBTVQH15", "Phê duyệt Đề án 356/ĐA-CP sắp xếp đơn vị hành chính cấp xã; xác định địa bàn từng TAND khu vực."],
  ["27/6/2025", "Nghị quyết 81/2025/UBTVQH15", "Thành lập 355 TAND khu vực toàn quốc, trong đó có 19 TAND khu vực tại TP.HCM."],
  ["01/7/2025", "TAND Khu vực 1 chính thức hoạt động", "Quyết định 114/QĐ-TANDTC công bố địa điểm trụ sở. Các vụ án đang thụ lý tại ba tòa cũ được kế thừa giải quyết."],
];

export const leaders: {
  chief: { photo: string | null; name: string; role: string; note: string };
  deputies: Row2[];
  courts: string[];
} = {
  chief: {
    photo: "/images/chanh-an.jpg",
    name: "Ông Nguyễn Quang Huynh", role: "Chánh án", note: "Chánh án đầu tiên, nguyên Chánh án TAND Quận 1" },
  deputies: [
    ["Ông Trần Thanh Sơn", "nguyên Chánh án TAND Quận 3"], ["Ông Nguyễn Trung Tính", "nguyên Chánh án TAND Quận 4"],
    ["Ông Tôn Trung Tuấn", "nguyên Phó Chánh án TAND Quận 1"], ["Bà Hoàng Thị Ánh", "nguyên Phó Chánh án TAND Quận 1"],
    ["Bà Nguyễn Thị Tình Duyên", "nguyên Phó Chánh án TAND Quận 3"], ["Bà Trần Thị Mỹ Ngọc", "nguyên Phó Chánh án TAND Quận 3"],
    ["Bà Nguyễn Thị Mỹ Duyên", "nguyên Phó Chánh án TAND Quận 4"], ["Ông Tần Quốc Bình", "nguyên Phó Chánh án TAND Quận 4"],
  ],
  courts: ["Hình sự", "Dân sự", "Kinh tế", "Hành chính", "Gia đình & Người chưa thành niên", "Phá sản", "Sở hữu trí tuệ"],
};

export const powers: Row2[] = [
  ["Hình sự", "Xét xử sơ thẩm các vụ án xảy ra trên địa bàn 10 phường, trừ các tội có khung hình phạt chung thân hoặc tử hình thuộc thẩm quyền TAND TP.HCM."],
  ["Dân sự & Hôn nhân gia đình", "Tranh chấp hợp đồng, quyền sử dụng đất, thừa kế, tài sản chung vợ chồng; ly hôn, chia tài sản, nuôi con; tuyên bố mất năng lực hành vi, mất tích, chết; xác định cha, mẹ, con."],
  ["Hành chính", "Khiếu kiện quyết định, hành vi hành chính của UBND phường và cơ quan nhà nước cấp cơ sở trên địa bàn."],
  ["Kinh doanh thương mại & Lao động", "Tranh chấp hợp đồng kinh doanh thương mại; hợp đồng lao động, xử lý kỷ luật lao động; tranh chấp lao động tập thể."],
];

export const special = {
  note: "Căn cứ khoản 2, 3 Điều 4 Nghị quyết 81/2025/UBTVQH15, đây là một trong hai tòa duy nhất cả nước (cùng TAND Khu vực 2 – Hà Nội) có thẩm quyền xét xử vụ việc sở hữu trí tuệ.",
  bankruptcy: ["Cần Thơ", "TP. Hồ Chí Minh", "An Giang", "Cà Mau", "Đồng Nai", "Đồng Tháp", "Lâm Đồng", "Tây Ninh", "Vĩnh Long"],
  ip: ["Cần Thơ", "Đà Nẵng", "TP. Hồ Chí Minh", "An Giang", "Cà Mau", "Đắk Lắk", "Đồng Nai", "Đồng Tháp", "Gia Lai", "Khánh Hòa", "Lâm Đồng", "Quảng Ngãi", "Tây Ninh", "Vĩnh Long"],
};

export const filing = {
  ways: ["Nộp trực tiếp tại một trong ba cơ sở (tùy địa bàn phát sinh vụ việc)", "Gửi qua bưu điện đến trụ sở chính: Số 4-6 Lý Tự Trọng, Phường Sài Gòn, TP.HCM", "Ủy quyền hợp pháp cho người thân hoặc luật sư nộp và theo dõi hồ sơ", "Nộp qua Cổng dịch vụ công quốc gia (khi được tích hợp theo lộ trình chuyển đổi số)"],
  docs: ["Giấy tờ tùy thân: CCCD/CMND/Hộ chiếu (bản sao)", "Đơn khởi kiện/đơn yêu cầu (theo mẫu của TAND hoặc tự soạn đúng nội dung)", "Tài liệu, chứng cứ liên quan (bản sao)", "Giấy tờ đặc thù theo loại vụ việc (sổ đỏ, hợp đồng, giấy tờ doanh nghiệp…)"],
  notes: ["Ghi đúng tên cơ quan: “TÒA ÁN NHÂN DÂN KHU VỰC 1 TP. HỒ CHÍ MINH”", "Ghi đúng địa chỉ: “Số 4-6 Lý Tự Trọng, Phường Sài Gòn, TP. Hồ Chí Minh”", "Không dùng tên cũ: TAND Quận 1, Quận 3, Quận 4 (đã chấm dứt hoạt động từ 01/7/2025)", "Vụ án thụ lý tại ba tòa cũ trước 01/7/2025 tiếp tục được TAND Khu vực 1 kế thừa giải quyết"],
};