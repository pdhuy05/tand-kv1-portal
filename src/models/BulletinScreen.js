/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/**
 * Một màn hình TV mở trang /ban-tin. TV tự đăng ký khi mở trang lần đầu (mã thiết bị nằm trong localStorage,
 * hoặc đặt cố định bằng đường dẫn /ban-tin?tv=ten-man-hinh), quản trị viên đặt tên và chọn cho từng TV:
 *  - mode 'manual' : đứng yên, người xem tự bấm đổi tab (như trước đây)
 *  - mode 'auto'   : tự chuyển tab, mỗi tab dừng `seconds` giây rồi sang tab kế (hết thì quay lại tab đầu)
 *  - tabs          : những danh mục TV này được hiện, theo đúng thứ tự. Rỗng = hiện tất cả danh mục đang bật (mỗi tab 30 giây).
 *  - slides        : "hình nền trình chiếu" — ảnh/video thiết kế sẵn (thay cho việc chép vào USB rồi cắm vào TV), chiếu TOÀN MÀN HÌNH.
 *  - slideMode     : 'off' (không dùng) | 'mix' (xen kẽ: chạy hết vòng các tab rồi chiếu hết hình nền, rồi quay lại; cần mode 'auto')
 *                    | 'only' (chỉ chiếu hình nền, lặp mãi — TV không hiện bản tin)
 *  - slideFit      : 'contain' (hiện trọn hình, không cắt) | 'cover' (phủ kín màn hình, có thể cắt mép)
 */
const tabSchema = new mongoose.Schema(
  {
    categoryKey: { type: String, required: true, trim: true, lowercase: true },
    seconds: { type: Number, default: 30, min: 5, max: 3600 },
  },
  { _id: false },
);

const slideSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true, maxlength: 300 }, // /uploads/bulletin/...
    name: { type: String, default: '', trim: true, maxlength: 200 },
    type: { type: String, enum: ['image', 'video'], default: 'image' },
    seconds: { type: Number, default: 10, min: 3, max: 3600 }, // ảnh nằm yên bấy nhiêu giây; video phát hết mới chuyển
    active: { type: Boolean, default: true },
  },
  { _id: false },
);

const bulletinScreenSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 60 },
    name: { type: String, default: '', trim: true, maxlength: 60 },
    mode: { type: String, enum: ['manual', 'auto'], default: 'manual' },
    tabs: { type: [tabSchema], default: [] },
    slideMode: { type: String, enum: ['off', 'mix', 'only'], default: 'off' },
    slideFit: { type: String, enum: ['contain', 'cover'], default: 'contain' },
    slides: { type: [slideSchema], default: [] },
    lastSeenAt: { type: Date, default: null }, // lần cuối TV báo "tôi đang mở"
    info: { type: String, default: '', maxlength: 40 }, // độ phân giải TV báo lên, VD 1920x1080
    identifyAt: { type: Date, default: null }, // quản trị bấm "Nhận diện" → TV hiện to tên của nó vài giây
  },
  { timestamps: true },
);

// Next.js (chế độ dev) giữ lại model cũ trong bộ nhớ khi sửa file này → trường mới (slides...) bị bỏ qua âm thầm khi lưu.
// Nếu model đang nạp là bản cũ (thiếu "slides") thì đăng ký lại bằng schema mới.
if (mongoose.models.BulletinScreen && !mongoose.models.BulletinScreen.schema.path('slides')) {
  delete mongoose.models.BulletinScreen;
  if (mongoose.connection && mongoose.connection.models) delete mongoose.connection.models.BulletinScreen;
}
module.exports = mongoose.models.BulletinScreen || mongoose.model('BulletinScreen', bulletinScreenSchema);