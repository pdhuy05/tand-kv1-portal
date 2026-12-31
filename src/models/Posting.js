/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/** Một mục niêm yết/thông báo, thuộc về 1 Section (qua sectionKey). */
const postingSchema = new mongoose.Schema(
  {
    sectionKey: { type: String, required: true, trim: true, lowercase: true, index: true },
    title: { type: String, required: true, trim: true },
    content: { type: String, default: '', trim: true }, // tóm tắt / nội dung ngắn, hiển thị dạng văn bản thường
    fileUrl: { type: String, default: '', trim: true }, // link dán tay HOẶC đường dẫn file đã upload (/uploads/postings/...)
    fileType: { type: String, enum: ['', 'pdf', 'image', 'doc'], default: '' }, // loại file đính kèm, để trang public biết cách hiển thị
    publishedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: null }, // để trống = không hết hạn
    pinned: { type: Boolean, default: false }, // ghim lên đầu danh sách
    active: { type: Boolean, default: true },
  },
  { timestamps: true },
);

module.exports = mongoose.models.Posting || mongoose.model('Posting', postingSchema);