/* eslint-disable */
'use strict';

const mongoose = require('mongoose');

/** Nhật ký mỗi lần import file Excel */
const importBatchSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    mode: { type: String, enum: ['upsert', 'replace'], required: true },
    totalRows: { type: Number, default: 0 },
    inserted: { type: Number, default: 0 },
    updated: { type: Number, default: 0 },
    deleted: { type: Number, default: 0 },
    errorRows: { type: Number, default: 0 },
    dateFrom: String,
    dateTo: String,
    importedBy: { type: String, default: '' },
  },
  { timestamps: true },
);

module.exports = mongoose.models.ImportBatch || mongoose.model('ImportBatch', importBatchSchema);
