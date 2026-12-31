/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/**
 * Cờ đánh dấu "việc này đã làm rồi" (vd: đã nạp dải tin mặc định).
 * Dùng để các bước khởi tạo chỉ chạy MỘT lần, không chạy lại khi người dùng cố tình xóa hết dữ liệu.
 */
const appFlagSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true },
    value: { type: mongoose.Schema.Types.Mixed, default: true },
  },
  { timestamps: true },
);

module.exports = mongoose.models.AppFlag || mongoose.model('AppFlag', appFlagSchema);