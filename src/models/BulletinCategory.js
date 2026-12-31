/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/**
 * Danh mục của trang "Bản tin hoạt động" (menu dọc bên trái trang toàn màn hình /ban-tin).
 * Khác với Section (chuyên mục Niêm yết/Thông báo) và CaseCategory (loại án trong Lịch xét xử).
 * `columns` = số cột card hiển thị khi chọn danh mục này (bố cục 1x1, 2 cột, 3 cột, 4 cột).
 */
const bulletinCategorySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 40 },
    label: { type: String, required: true, trim: true, maxlength: 60 },
    description: { type: String, default: '', trim: true },
    icon: { type: String, default: 'news', trim: true },
    columns: { type: Number, default: 2, min: 1, max: 4 },
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true },

    // ----- Bố cục tùy chỉnh (kéo thả từng card, giống layout của Chuyên mục nội dung) -----
    // 'auto'   = tự xếp card thành `columns` cột đều nhau
    // 'custom' = xếp tay theo lưới `gridCols` cột: mỗi card 1 khối (x, y, w, h), cao 1 hàng = rowHeight (đo ở bề rộng chuẩn 1200px, co giãn theo màn hình)
    layoutMode: { type: String, enum: ['auto', 'custom'], default: 'auto' },
    gridCols: { type: Number, default: 12, min: 4, max: 24 },
    rowHeight: { type: Number, default: 60, min: 30, max: 200 },
    fit: { type: String, enum: ['contain', 'cover'], default: 'contain' }, // contain = thấy trọn ảnh; cover = phủ đầy khối (có thể cắt)
    blocks: {
      type: [
        new mongoose.Schema(
          {
            cardId: { type: mongoose.Schema.Types.ObjectId, ref: 'BulletinCard', required: true },
            x: { type: Number, required: true },
            y: { type: Number, required: true },
            w: { type: Number, required: true },
            h: { type: Number, required: true },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
  },
  { timestamps: true },
);

// Next.js (dev) giữ model cũ trong bộ nhớ qua các lần sửa file. Model cũ chưa có các trường bố cục nên Mongoose
// âm thầm bỏ qua chúng khi lưu (báo "Đã lưu" nhưng không ghi gì). Phát hiện model cũ thì biên dịch lại bằng schema mới.
const NAME = 'BulletinCategory';
if (mongoose.models[NAME] && !mongoose.models[NAME].schema.path('layoutMode')) {
  if (typeof mongoose.deleteModel === 'function') mongoose.deleteModel(NAME);
  else delete mongoose.models[NAME];
}

module.exports = mongoose.models[NAME] || mongoose.model(NAME, bulletinCategorySchema);