'use strict';

/**
 * Các hàm chuẩn hóa dữ liệu lấy từ file Excel lịch xét xử.
 * Không phụ thuộc thư viện ngoài để dễ test.
 */

// Mã loại án nằm ở đuôi số hồ sơ, ví dụ 2070/2026/TLST-DS
const CASE_TYPES = {
  DS: 'Dân sự',
  KDTM: 'Kinh doanh thương mại',
  HS: 'Hình sự',
  HN: 'Hôn nhân và gia đình',
  LD: 'Lao động',
  HC: 'Hành chính',
};

/** Bỏ dấu tiếng Việt: "Nguyễn Đình" -> "Nguyen Dinh" */
function removeDiacritics(input) {
  return String(input ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

/** Chuẩn hóa để so khớp / tìm kiếm: bỏ dấu, chữ thường, gộp khoảng trắng */
function normKey(input) {
  return removeDiacritics(input).toLowerCase().replace(/\s+/g, ' ').trim();
}

/** Gộp khoảng trắng, xóa xuống dòng thừa */
function cleanText(input) {
  return String(input ?? '').replace(/\s+/g, ' ').trim();
}

/** "dân SỰ" -> "Dân Sự" */
function toTitleCase(input) {
  return cleanText(input)
    .toLowerCase()
    .replace(/(^|\s)(\S)/g, (_, space, ch) => space + ch.toUpperCase());
}

function escapeRegExp(input) {
  return String(input).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const pad2 = (n) => String(n).padStart(2, '0');

function isValidYMD(y, m, d) {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/**
 * Ngày trong Excel có thể là: chuỗi "30/09/2026", số serial, hoặc Date.
 * Trả về "YYYY-MM-DD" hoặc null nếu không hợp lệ.
 * (Chuỗi luôn hiểu theo kiểu Việt Nam: ngày/tháng/năm.)
 */
function parseDate(value) {
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = value.getUTCFullYear();
    const m = value.getUTCMonth() + 1;
    const d = value.getUTCDate();
    return isValidYMD(y, m, d) ? `${y}-${pad2(m)}-${pad2(d)}` : null;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    // Excel serial date (mốc 1899-12-30)
    const dt = new Date(Math.round((value - 25569) * 86400 * 1000));
    return parseDate(dt);
  }

  const s = cleanText(value);
  let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) {
    const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return isValidYMD(y, mo, d) ? `${y}-${pad2(mo)}-${pad2(d)}` : null;
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    return isValidYMD(y, mo, d) ? `${y}-${pad2(mo)}-${pad2(d)}` : null;
  }
  return null;
}

/**
 * Giờ có thể là "09:00:00", "9h30", số thập phân của ngày (0.375), hoặc Date.
 * Trả về "HH:mm" hoặc null.
 */
function parseTime(value) {
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${pad2(value.getUTCHours())}:${pad2(value.getUTCMinutes())}`;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    const frac = value - Math.floor(value);
    const totalMin = Math.round(frac * 24 * 60) % 1440;
    return `${pad2(Math.floor(totalMin / 60))}:${pad2(totalMin % 60)}`;
  }

  const m = cleanText(value).match(/^(\d{1,2})\s*[:hH]\s*(\d{1,2})?(?::\d{1,2})?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2] ?? 0);
  if (h > 23 || mi > 59) return null;
  return `${pad2(h)}:${pad2(mi)}`;
}

/**
 * "Cơ sơ 1 - Phòng Xử Tầng 1 (Dân sự)\n"
 *   -> { campus: 'Cơ sở 1', roomName: 'Phòng Xử Tầng 1', tags: ['Dân Sự'], label: 'Cơ sở 1 - Phòng Xử Tầng 1 (Dân Sự)' }
 * Sửa luôn lỗi chính tả "Cơ sơ" và khác biệt hoa/thường trong dữ liệu gốc.
 */
function parseRoom(raw) {
  let s = cleanText(raw).replace(/cơ\s+sơ/gi, 'Cơ sở');

  let tags = [];
  const tagMatch = s.match(/\(([^)]*)\)/);
  if (tagMatch) {
    tags = tagMatch[1]
      .split(',')
      .map((t) => toTitleCase(t))
      .filter(Boolean);
    s = cleanText(s.replace(tagMatch[0], ''));
  }

  let campus = '';
  let roomName = s;
  const idx = s.indexOf(' - ');
  if (idx > -1) {
    campus = cleanText(s.slice(0, idx));
    roomName = cleanText(s.slice(idx + 3));
  }

  // Nhãn phòng GIỮ cả phần trong ngoặc, vì "Tầng Trệt (Hình Sự)" và
  // "Tầng Trệt (Vị Thành Niên)" trong dữ liệu thực tế là hai phòng khác nhau.
  const base = campus ? `${campus} - ${roomName}` : roomName;
  const label = tags.length ? `${base} (${tags.join(', ')})` : base;
  const isJuvenile = normKey(`${roomName} ${tags.join(' ')}`).includes('vi thanh nien');
  const isOnline = tags.some((t) => normKey(t).includes('truc tuyen'));

  return { campus, roomName, tags, label, isJuvenile, isOnline };
}

/**
 * "2070/2026/TLST-DS" -> { number: '2070/2026/TLST-DS', year: 2026, code: 'DS', type: 'Dân sự' }
 */
function parseCaseNumber(raw) {
  const s = cleanText(raw).toUpperCase();
  const m = s.match(/^(\d+)\/(\d{4})\/[A-Z]+-([A-Z]+)$/);
  if (!m) return { number: s, year: null, code: null, type: null, valid: false };
  const code = m[3];
  return {
    number: s,
    year: Number(m[2]),
    code,
    type: CASE_TYPES[code] || code,
    valid: true,
  };
}

module.exports = {
  CASE_TYPES,
  removeDiacritics,
  normKey,
  cleanText,
  toTitleCase,
  escapeRegExp,
  parseDate,
  parseTime,
  parseRoom,
  parseCaseNumber,
};
