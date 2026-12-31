export type NavEntry = { key: string; label: string; href: string; locked?: boolean };

// Toàn bộ chữ, logo, liên hệ hiển thị trên website nằm ở đây. Sửa xong lưu file là trang tự cập nhật.
export const site = {
  portalName: "CỔNG THÔNG TIN ĐIỆN TỬ",
  courtName: "TÒA ÁN NHÂN DÂN KHU VỰC 1 - THÀNH PHỐ HỒ CHÍ MINH",
  // Tên ngắn đứng sau tiêu đề mỗi trang trên tab trình duyệt: "Giới thiệu - TAND Khu vực 1 TP. Hồ Chí Minh"
  shortName: "TAND Khu vực 1 TP. Hồ Chí Minh",
  pageTitle: "Lịch xét xử",
  pageSubtitle: "Tra cứu lịch xét xử theo loại án, từ khóa và ngày xét xử.",
  // Đoạn dẫn có chữ cái đầu phóng lớn (drop cap) ở trang chủ
  intro:
    "Lịch xét xử được công bố công khai theo từng phiên tòa. Chọn loại án, nhập tên đương sự, số hồ sơ hoặc tên người xử, hoặc chọn một ngày cụ thể để xem các phiên tòa hôm đó. Khi chưa chọn ngày, danh sách hiển thị từ hôm nay trở đi.",

  logo: "/logo/logo.png" as string | null,


  // Thông tin "ấn bản" kiểu báo in: hiện ở đầu và cuối trang
  edition: {
    volume: "Số 1",
    place: "Thành phố Hồ Chí Minh",
    footer: "Ấn bản điện tử · Thành phố Hồ Chí Minh",
  },

  // Các mục CỐ ĐỊNH của thanh menu (trang hệ thống gắn sẵn trong code).
  // - Thêm mục mới: thêm một dòng vào đây (key không trùng, không đổi sau này). Mục mới tự hiện trên menu
  //   và tự xuất hiện trong Admin → "Menu & chuyên mục" để quản trị bật/ẩn, không cần sửa thêm chỗ nào khác.
  // - locked: true  → quản trị KHÔNG ẩn được mục này. Mặc định không mục nào bị khóa: quản trị ẩn được tất cả;
  //   khi ẩn hết, trang chủ tự hiện "trang chào" (logo + tên tòa án).
  // - Trang chủ "/" không còn là Lịch xét xử cứng: quản trị chọn trang chính ở Admin → "Menu & chuyên mục".
  // - Thứ tự và tên hiển thị do file này quyết định; chỉ việc ẩn/hiện do quản trị chỉnh ở Admin.
  nav: [
    { key: "lich-xet-xu", label: "Lịch xét xử", href: "/lich-xet-xu" },
    { key: "ban-tin", label: "Bản tin hoạt động", href: "/ban-tin" },
    { key: "gioi-thieu", label: "Giới thiệu", href: "/gioi-thieu" },
  ] as NavEntry[],

  // Trang chào: hiện ở "/" khi quản trị chọn "Trang chào" làm trang chính, hoặc khi đã ẩn hết mục menu.
  welcome: {
    menuTitle: "Truy cập nhanh",
    note: "Cổng thông tin đang được cập nhật. Xin vui lòng quay lại sau.",
  },

  weather: { lat: 10.7786, lon: 106.7022, label: "TP.HCM" },

  address: "Địa chỉ: Số 4-6 Lý Tự Trọng, Phường Sài Gòn, Thành phố Hồ Chí Minh",
  phone: "Điện thoại: (cập nhật)",
  email: "Email: (cập nhật)",
  copyright: "© 2026. Toàn bộ bản quyền thuộc Tòa án nhân dân Khu vực 1 - Thành phố Hồ Chí Minh.",
};