/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/** Lịch sử trò chuyện với Trợ lý AI. Chỉ lưu CHỮ (không lưu ảnh/video gốc) để nhẹ và đỡ lộ dữ liệu. */
const aiConversationSchema = new mongoose.Schema(
  {
    owner: { type: String, required: true, index: true, maxlength: 60 }, // tên quản trị viên (theo ADMIN_KEY/ADMIN_KEYS)
    title: { type: String, default: 'Cuộc trò chuyện mới', maxlength: 120 },
    messages: {
      type: [
        {
          _id: false,
          role: { type: String, enum: ['user', 'assistant'], required: true },
          text: { type: String, default: '', maxlength: 12000 },
          files: { type: [String], default: [] }, // tên các tệp người dùng gửi kèm
          actionIds: { type: [mongoose.Schema.Types.ObjectId], default: [] },
          at: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
  },
  { timestamps: true },
);

aiConversationSchema.index({ owner: 1, updatedAt: -1 });
aiConversationSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 180 * 86400 });

module.exports = mongoose.models.AiConversation || mongoose.model('AiConversation', aiConversationSchema);