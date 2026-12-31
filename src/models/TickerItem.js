/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/** Một mục trong dải "Bản tin" chạy ngang. href để trống = mục chỉ để đọc, không bấm được. */
const tickerItemSchema = new mongoose.Schema(
  {
    // Chữ hiển thị. Có thể chèn {tu_ngay} {den_ngay} {cap_nhat} để tự lấy số liệu thật từ dữ liệu xét xử.
    text: { type: String, required: true, trim: true, maxlength: 300 },
    href: { type: String, default: '', trim: true, maxlength: 1000 }, // "/duong-dan-noi-bo" hoặc "https://..."
    order: { type: Number, default: 0, index: true },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

module.exports = mongoose.models.TickerItem || mongoose.model('TickerItem', tickerItemSchema);