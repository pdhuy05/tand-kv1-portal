/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/** Một card (ảnh + tiêu đề) hiển thị trong trang Bản tin hoạt động, gán vào 1 BulletinCategory qua categoryKey. */
const bulletinCardSchema = new mongoose.Schema(
  {
    categoryKey: { type: String, required: true, trim: true, lowercase: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 300 },
    caption: { type: String, default: '', trim: true }, // đoạn mô tả ngắn, hiện khi bấm vào card
    imageUrl: { type: String, default: '', trim: true }, // /uploads/bulletin/... hoặc link ảnh dán tay
    linkUrl: { type: String, default: '', trim: true }, // bài viết gốc (không bắt buộc)
    // Nhiều tệp đính kèm (PDF, ảnh, video, Word/Excel). Khi bấm xem card, các tệp xếp thành danh sách cuộn được.
    attachments: {
      type: [
        {
          _id: false,
          url: { type: String, required: true, trim: true },
          name: { type: String, default: '', trim: true },
          caption: { type: String, default: '', trim: true, maxlength: 1000 }, // mô tả riêng của từng ảnh/tệp
          type: { type: String, enum: ['pdf', 'image', 'video', 'doc'], default: 'doc' },
        },
      ],
      default: [],
    },
    slideSeconds: { type: Number, default: 8, min: 2, max: 120 }, // số giây mỗi ảnh/trang nằm yên trong ô card trước khi chuyển sang ảnh kế
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
    // Mức độ thông báo: normal = thẻ thường · notice = "Lưu ý" (viền kép) · urgent = "Khẩn" (viền đỏ). Chỉ để làm nổi bật khung trên trang Bản tin.
    priority: { type: String, enum: ['normal', 'notice', 'urgent'], default: 'normal' },
    pinned: { type: Boolean, default: false }, // ghim lên đầu danh sách (chế độ bố cục tự động)
    expiresAt: { type: Date, default: null }, // hết thời điểm này thẻ tự ẩn khỏi trang Bản tin; null = không hết hạn
  },
  { timestamps: true },
);

// Dev server nạp lại file nhưng giữ model cũ trong bộ nhớ → schema thiếu `attachments`, mongoose lặng lẽ bỏ ảnh/tệp khi lưu.
// Nếu model đang có là bản cũ thì gỡ ra để đăng ký lại bằng schema mới.
if (mongoose.models.BulletinCard) {
  const sub = mongoose.models.BulletinCard.schema.path('attachments');
  if (!sub || !sub.schema || !sub.schema.path('caption') || !mongoose.models.BulletinCard.schema.path('slideSeconds') || !mongoose.models.BulletinCard.schema.path('priority')) mongoose.deleteModel('BulletinCard');
}

module.exports = mongoose.models.BulletinCard || mongoose.model('BulletinCard', bulletinCardSchema);