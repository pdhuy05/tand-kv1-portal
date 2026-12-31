/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/**
 * Danh mục loại án (DS, HS, KDTM, ...). Tách riêng khỏi Hearing để admin có thể
 * thêm/sửa/ẩn danh mục mà không cần sửa code — nền tảng để mở rộng thêm các
 * danh mục dữ liệu khác trong tương lai.
 */
const caseCategorySchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 12 },
    label: { type: String, required: true, trim: true },
    color: { type: String, default: 'slate' },
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true }, // tắt = ẩn khỏi bộ lọc công khai, dữ liệu cũ vẫn giữ nguyên
    isDefault: { type: Boolean, default: false }, // được tạo sẵn lúc khởi tạo hệ thống
  },
  { timestamps: true },
);

module.exports = mongoose.models.CaseCategory || mongoose.model('CaseCategory', caseCategorySchema);