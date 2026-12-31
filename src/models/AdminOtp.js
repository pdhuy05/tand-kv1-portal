/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/**
 * Mã OTP tạm thời cho bước xác thực email khi đăng nhập quản trị.
 * Một bản ghi = một lượt đăng nhập đang chờ nhập mã (gắn với loginId ngẫu nhiên).
 * Tự xóa khỏi MongoDB khi quá hạn (TTL trên expiresAt) — không cần dọn tay.
 */
const adminOtpSchema = new mongoose.Schema(
  {
    loginId: { type: String, required: true, unique: true, index: true }, // token ngẫu nhiên, KHÔNG phải mật khẩu
    name: { type: String, required: true, maxlength: 40 }, // tên quản trị viên (khớp với tên trong ADMIN_KEY/ADMIN_KEYS)
    ip: { type: String, default: '', maxlength: 64 },
    codeHash: { type: String, required: true }, // sha256 hex của mã 6 số, KHÔNG lưu mã thật
    attempts: { type: Number, default: 0 }, // số lần nhập sai mã OTP (tối đa 5)
    expiresAt: { type: Date, required: true }, // hết hạn sau 5 phút kể từ lúc gửi mail
  },
  { timestamps: true },
);
adminOtpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.models.AdminOtp || mongoose.model('AdminOtp', adminOtpSchema);