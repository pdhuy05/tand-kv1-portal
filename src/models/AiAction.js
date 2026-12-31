/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/**
 * Một "đề xuất hành động" do Trợ lý AI tạo ra. AI KHÔNG tự ghi dữ liệu: nó chỉ tạo bản ghi này (status = draft).
 * Người quản trị bấm "Áp dụng" thì máy chủ mới gọi API quản trị có sẵn để thực hiện (status = applied).
 * Lưu đủ thông tin trước/sau và các bước hoàn tác (undo) để có nút "Hoàn tác" và để tra cứu về sau.
 */
const aiActionSchema = new mongoose.Schema(
  {
    conversationId: { type: mongoose.Schema.Types.ObjectId, index: true },
    tool: { type: String, required: true, maxlength: 60 },
    title: { type: String, required: true, maxlength: 200 },
    summary: { type: String, default: '', maxlength: 1500 },
    // Bảng "Trước → Sau" hiện trên thẻ xác nhận. uncertain = AI không chắc chắn về ô này (đọc từ ảnh mờ, đoán…)
    rows: {
      type: [
        {
          _id: false,
          label: { type: String, default: '', maxlength: 120 },
          before: { type: String, default: '', maxlength: 600 },
          after: { type: String, default: '', maxlength: 600 },
          uncertain: { type: Boolean, default: false },
        },
      ],
      default: [],
    },
    risk: { type: String, enum: ['write', 'danger'], default: 'write' }, // danger = xóa / không hoàn tác được: phải tick xác nhận riêng
    undoable: { type: Boolean, default: false },
    input: { type: mongoose.Schema.Types.Mixed, default: {} }, // tham số đã kiểm tra hợp lệ của công cụ
    status: { type: String, enum: ['draft', 'applied', 'rejected', 'undone', 'failed'], default: 'draft', index: true },
    createdBy: { type: String, default: '', maxlength: 60 },
    appliedBy: { type: String, default: '', maxlength: 60 },
    appliedAt: { type: Date, default: null },
    undoneAt: { type: Date, default: null },
    result: { type: mongoose.Schema.Types.Mixed, default: null },
    undo: { type: mongoose.Schema.Types.Mixed, default: null }, // { steps: [{ method, path, json }], note }
    error: { type: String, default: '', maxlength: 600 },
  },
  { timestamps: true },
);

aiActionSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 86400 }); // tự xóa sau 180 ngày

module.exports = mongoose.models.AiAction || mongoose.model('AiAction', aiActionSchema);