/* eslint-disable */
'use strict';

const CaseCategory = require('../models/CaseCategory');
const { CASE_TYPES } = require('./normalize');

const DEFAULT_COLORS = {
  HS: 'rose',
  DS: 'sky',
  HN: 'fuchsia',
  KDTM: 'amber',
  LD: 'emerald',
  HC: 'indigo',
};

/** Chạy 1 lần: nếu bảng danh mục trống thì nạp sẵn các loại án cũ đang hardcode. */
async function ensureDefaultCategories() {
  const count = await CaseCategory.estimatedDocumentCount();
  if (count > 0) return;
  const codes = Object.keys(CASE_TYPES);
  await CaseCategory.insertMany(
    codes.map((code, i) => ({
      code,
      label: CASE_TYPES[code],
      color: DEFAULT_COLORS[code] || 'slate',
      order: i,
      active: true,
      isDefault: true,
    })),
    { ordered: false },
  ).catch(() => {}); // bỏ qua lỗi trùng khi có race condition giữa nhiều request
}

// Màu gợi ý (hex) để tự gán cho mã loại án mới; ưu tiên màu chưa có danh mục nào dùng.
const AUTO_COLORS = [
  '#f43f5e', '#0ea5e9', '#10b981', '#f59e0b', '#8b5cf6', '#14b8a6',
  '#f97316', '#6366f1', '#84cc16', '#d946ef', '#06b6d4',
];

/**
 * Đảm bảo mọi mã trong `codes` đều có trong Danh mục loại án.
 * Mã chưa có sẽ được tự thêm (tên = chính mã đó, tự chọn màu, bật hiển thị) — quản trị viên
 * có thể đổi tên/màu hoặc xóa sau ở trang Danh mục loại án.
 * Mã đã có (kể cả đang tắt) giữ nguyên, không bị đụng tới.
 * Trả về danh sách mã vừa được thêm mới.
 */
async function ensureCategoriesForCodes(codes) {
  const wanted = [...new Set((codes || []).map((c) => String(c || '').trim().toUpperCase()).filter(Boolean))];
  if (!wanted.length) return [];

  const all = await CaseCategory.find().select('code color order').lean();
  const have = new Set(all.map((c) => c.code));
  const missing = wanted.filter((c) => !have.has(c) && /^[A-Z0-9]{1,12}$/.test(c)).sort();
  if (!missing.length) return [];

  const usedColors = new Set(all.map((c) => String(c.color || '').toLowerCase()));
  const freeColors = AUTO_COLORS.filter((c) => !usedColors.has(c));
  let nextOrder = all.reduce((m, c) => Math.max(m, c.order ?? 0), -1) + 1;

  const docs = missing.map((code, i) => ({
    code,
    label: CASE_TYPES[code] || code,
    color: freeColors[i] || AUTO_COLORS[(all.length + i) % AUTO_COLORS.length],
    order: nextOrder + i,
    active: true,
    isDefault: false,
  }));

  // ordered:false + bắt lỗi trùng: an toàn khi 2 request chạy cùng lúc
  await CaseCategory.insertMany(docs, { ordered: false }).catch(() => {});
  return missing;
}

/** Quét các phiên xét xử đã có trong DB, mã nào chưa có danh mục thì tự thêm (vá cả dữ liệu đã nhập trước đây). */
async function syncCategoriesFromHearings() {
  const Hearing = require('../models/Hearing');
  const codes = await Hearing.distinct('caseTypeCode');
  return ensureCategoriesForCodes(codes.filter(Boolean));
}

module.exports = { ensureDefaultCategories, ensureCategoriesForCodes, syncCategoriesFromHearings };