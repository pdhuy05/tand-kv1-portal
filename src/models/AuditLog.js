/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/** Nhật ký thao tác quản trị: ai, từ IP nào, làm gì, lúc nào. Chỉ ghi, không sửa. Tự xóa sau 400 ngày. */
const auditSchema = new mongoose.Schema({
  at: { type: Date, default: Date.now },
  admin: { type: String, default: '', maxlength: 60 },
  ip: { type: String, default: '', maxlength: 64 },
  action: { type: String, required: true, maxlength: 200 }, // vd "POST /api/admin/postings"
  detail: { type: String, default: '', maxlength: 300 },
});
auditSchema.index({ at: -1 });
auditSchema.index({ at: 1 }, { expireAfterSeconds: 400 * 86400 });

module.exports = mongoose.models.AuditLog || mongoose.model('AuditLog', auditSchema);