/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/**
 * Danh mục nội dung cấp menu (khác với CaseCategory = loại án bên trong Lịch xét xử).
 * Mỗi Section tương ứng 1 mục trên thanh nav công khai, trỏ tới trang /danh-muc/{key}
 * liệt kê các Posting thuộc danh mục đó. Đây là nền tảng để sau này thêm bao nhiêu
 * danh mục tùy ý (Niêm yết, Thông báo, Văn bản...) mà không cần sửa code.
 */
const sectionSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 40 },
    label: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    // "postings": danh sách bài niêm yết/thông báo — kiểu duy nhất hỗ trợ hiện tại,
    // để sẵn field này để mở rộng thêm kiểu nội dung khác trong tương lai.
    kind: { type: String, enum: ['postings'], default: 'postings' },
    order: { type: Number, default: 0 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

module.exports = mongoose.models.Section || mongoose.model('Section', sectionSchema);