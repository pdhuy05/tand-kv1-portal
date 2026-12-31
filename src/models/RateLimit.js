/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/**
 * Bộ đếm dùng chung cho giới hạn tần suất (gửi đơn, tra cứu, thử mật khẩu quản trị).
 * Lưu trong MongoDB nên không mất khi khởi động lại và dùng chung giữa nhiều máy chủ.
 * Bản ghi tự bị MongoDB xóa khi quá hạn (TTL trên expiresAt).
 */
const rateLimitSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    count: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
    lockedUntil: { type: Date, default: null }, // chỉ dùng cho khóa đăng nhập quản trị
  },
  { timestamps: false },
);
rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.models.RateLimit || mongoose.model('RateLimit', rateLimitSchema);