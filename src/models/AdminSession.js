/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/**
 * Phiên đăng nhập quản trị. Chỉ được tạo SAU KHI đã qua cả mật khẩu lẫn mã OTP (xem /api/admin/otp/verify).
 * Trình duyệt giữ token ngẫu nhiên trong cookie HttpOnly; ở đây chỉ lưu BẢN BĂM (sha256) của token,
 * nên lộ cơ sở dữ liệu cũng không đăng nhập được. Xóa bản ghi = thu hồi phiên ngay lập tức.
 */
const adminSessionSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    name: { type: String, required: true, index: true, maxlength: 60 }, // tên quản trị viên (theo ADMIN_KEY/ADMIN_KEYS)
    ip: { type: String, default: '', maxlength: 80 },
    ua: { type: String, default: '', maxlength: 200 },
    createdAt: { type: Date, default: Date.now },
    lastSeen: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true }, // hạn tuyệt đối
  },
  { versionKey: false },
);

adminSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB tự dọn phiên hết hạn

module.exports = mongoose.models.AdminSession || mongoose.model('AdminSession', adminSessionSchema);