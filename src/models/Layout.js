/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/**
 * Cấu hình layout tùy chỉnh cho 1 Section (danh mục nội dung).
 * Mỗi item gắn 1 Posting vào 1 ô trên lưới (x,y = vị trí, w,h = kích thước, theo đơn vị lưới).
 * Không có document nào cho 1 sectionKey = danh mục đó chưa thiết kế layout riêng,
 * trang public sẽ tự rơi về hiển thị danh sách mặc định.
 */
const layoutItemSchema = new mongoose.Schema(
  {
    postingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Posting', required: true },
    x: { type: Number, required: true },
    y: { type: Number, required: true },
    w: { type: Number, required: true },
    h: { type: Number, required: true },
  },
  { _id: false },
);

const layoutSchema = new mongoose.Schema(
  {
    sectionKey: { type: String, required: true, unique: true, trim: true, lowercase: true },
    cols: { type: Number, default: 12 },
    rowHeight: { type: Number, default: 36 },
    items: { type: [layoutItemSchema], default: [] },
  },
  { timestamps: true },
);

module.exports = mongoose.models.Layout || mongoose.model('Layout', layoutSchema);