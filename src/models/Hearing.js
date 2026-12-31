/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

const hearingSchema = new mongoose.Schema(
  {
    // Thời gian
    dateKey: { type: String, required: true, index: true }, // "YYYY-MM-DD" (so sánh chuỗi = so sánh ngày)
    time: { type: String, required: true }, // "HH:mm"
    startAt: { type: Date, required: true }, // mốc giờ Việt Nam (+07:00)

    // Phòng xử
    campus: { type: String, default: '', index: true }, // Trụ sở / Cơ sở 1 / Cơ sở 2
    roomName: { type: String, default: '' },
    roomLabel: { type: String, required: true, index: true },
    roomTags: { type: [String], default: [] },
    isOnline: { type: Boolean, default: false },

    // Vụ án
    title: { type: String, required: true }, // "Tên hồ sơ" (các bên đương sự)
    caseNumber: { type: String, required: true, index: true },
    caseYear: { type: Number, default: null },
    caseTypeCode: { type: String, default: null, index: true }, // DS, KDTM, HS, HN, LD, HC
    caseType: { type: String, default: null },
    disputeDetail: { type: String, default: '' },
    disputeKey: { type: String, default: '', index: true },
    experienceReview: { type: Boolean, default: false },
    note: { type: String, default: '' },

    // Thành phần
    judge: { type: String, default: '', index: true },
    clerk: { type: String, default: '', index: true },
    procuracy: { type: String, default: '' },
    assessorsActual: { type: [String], default: [] }, // Hội thẩm - thực tế
    assessorsChosen: { type: [String], default: [] }, // Hội thẩm - được chọn
    assessorsReserve: { type: [String], default: [] }, // Hội thẩm - dự khuyết

    // Trạng thái
    status: { type: String, enum: ['scheduled', 'postponed'], default: 'scheduled', index: true },
    statusText: { type: String, default: '' },
    isRestricted: { type: Boolean, default: false }, // vụ án vị thành niên / không công khai

    // Phục vụ tìm kiếm & upsert
    searchText: { type: String, default: '' }, // đã bỏ dấu, chữ thường
    assessorSearch: { type: String, default: '' }, // chỉ admin được tìm
    dedupeKey: { type: String, required: true, unique: true },

    importBatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'ImportBatch', index: true },
  },
  { timestamps: true },
);

// Sắp xếp/lọc mặc định: theo ngày rồi giờ
hearingSchema.index({ dateKey: 1, time: 1 });

module.exports = mongoose.models.Hearing || mongoose.model('Hearing', hearingSchema);
