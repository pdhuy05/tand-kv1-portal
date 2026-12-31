/* eslint-disable */
'use strict';

const ExcelJS = require('exceljs');
const {
  normKey,
  cleanText,
  parseDate,
  parseTime,
  parseRoom,
  parseCaseNumber,
} = require('./normalize');

/**
 * Tên cột (đã bỏ dấu, chữ thường) -> tên trường nội bộ.
 * Đọc theo TÊN CỘT nên người nhập Excel thêm/bớt/đổi thứ tự cột vẫn chạy được.
 * Các cột lặp tên ("Thực tế", "Được chọn", "Dự khuyết") được gom thành danh sách.
 */
const HEADER_ALIASES = {
  'ngay xet xu': 'date',
  'gio xet xu': 'time',
  'phong xet xu': 'room',
  'hinh thuc xu': 'format',
  'ten ho so': 'title',
  'ho so vu an': 'caseNumber',
  'quan he tranh chap': 'dispute',
  'chi tiet quan he tranh chap': 'disputeDetail',
  'rut kinh nghiem': 'review',
  'ghi chu': 'note',
  'tham phan': 'judge',
  'thu ky': 'clerk',
  'vien kiem sat': 'procuracy',
  'thuc te': 'assessorsActual',
  'duoc chon': 'assessorsChosen',
  'du khuyet': 'assessorsReserve',
  'trang thai phien xu': 'statusText',
};

const REQUIRED = {
  date: 'Ngày xét xử',
  time: 'Giờ xét xử',
  room: 'Phòng xét xử',
  title: 'Tên hồ sơ',
  caseNumber: 'Hồ sơ vụ án',
};

/** Lấy giá trị thuần từ ô exceljs (richText, công thức, hyperlink...) */
function cellValue(cell) {
  const v = cell.value;
  if (v === null || v === undefined) return null;
  if (typeof v === 'object' && !(v instanceof Date)) {
    if (Array.isArray(v.richText)) return v.richText.map((t) => t.text).join('');
    if ('result' in v) return v.result ?? null;
    if ('text' in v) return v.text;
    return null;
  }
  return v;
}

const isEmptyRow = (values) => values.every((v) => v === null || v === undefined || cleanText(v) === '');

/**
 * Đọc buffer .xlsx -> { rows, errors, warnings, stats }
 *  - rows: mảng object đã chuẩn hóa, sẵn sàng lưu MongoDB
 *  - errors: dòng bị bỏ qua (thiếu/sai dữ liệu bắt buộc)
 *  - warnings: cảnh báo không chặn (trùng dòng, trùng phòng cùng giờ, đã bỏ mã án lạ: nay tự thêm vào danh mục)
 */
async function parseHearingExcel(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error('File Excel không có sheet nào.');

  // 1) Tìm dòng tiêu đề trong 10 dòng đầu
  let headerRowNo = 0;
  let cols = {};
  for (let r = 1; r <= Math.min(10, ws.rowCount); r += 1) {
    const found = {};
    ws.getRow(r).eachCell({ includeEmpty: false }, (cell, c) => {
      const field = HEADER_ALIASES[normKey(cellValue(cell))];
      if (field) (found[field] = found[field] || []).push(c);
    });
    if (found.date && found.caseNumber) {
      headerRowNo = r;
      cols = found;
      break;
    }
  }
  if (!headerRowNo) {
    throw new Error('Không tìm thấy dòng tiêu đề. Cần có ít nhất cột "Ngày xét xử" và "Hồ sơ vụ án".');
  }
  const missing = Object.entries(REQUIRED).filter(([f]) => !cols[f]).map(([, label]) => label);
  if (missing.length) throw new Error(`Thiếu cột bắt buộc: ${missing.join(', ')}`);

  const rows = [];
  const errors = [];
  const warnings = [];
  const seenKeys = new Map(); // dedupeKey -> số dòng Excel
  const slotMap = new Map(); // ngày|giờ|phòng -> Set(số hồ sơ)
  const caseCodeCounts = {}; // mã loại án -> số dòng

  for (let r = headerRowNo + 1; r <= ws.rowCount; r += 1) {
    const row = ws.getRow(r);
    const get = (field) => (cols[field] ? cellValue(row.getCell(cols[field][0])) : null);
    const getList = (field) =>
      (cols[field] || [])
        .map((c) => cleanText(cellValue(row.getCell(c))))
        .filter(Boolean);

    const rawDate = get('date');
    const rawTime = get('time');
    const rawRoom = get('room');
    const rawTitle = get('title');
    const rawCase = get('caseNumber');

    if (isEmptyRow([rawDate, rawTime, rawRoom, rawTitle, rawCase])) continue; // dòng trống

    const rowErrors = [];
    const dateKey = parseDate(rawDate);
    if (!dateKey) rowErrors.push(`Ngày xét xử không hợp lệ: "${cleanText(rawDate)}"`);
    const time = parseTime(rawTime);
    if (!time) rowErrors.push(`Giờ xét xử không hợp lệ: "${cleanText(rawTime)}"`);
    if (!cleanText(rawRoom)) rowErrors.push('Thiếu phòng xét xử');
    if (!cleanText(rawTitle)) rowErrors.push('Thiếu tên hồ sơ');
    if (!cleanText(rawCase)) rowErrors.push('Thiếu số hồ sơ vụ án');
    if (rowErrors.length) {
      errors.push({ row: r, messages: rowErrors });
      continue;
    }

    const room = parseRoom(rawRoom);
    const kase = parseCaseNumber(rawCase);
    if (!kase.valid) {
      warnings.push({ row: r, message: `Số hồ sơ không đúng dạng chuẩn: "${kase.number}"` });
    } else {
      // Mã loại án lạ KHÔNG còn là cảnh báo: khi nhập, hệ thống tự thêm vào Danh mục loại án
      caseCodeCounts[kase.code] = (caseCodeCounts[kase.code] || 0) + 1;
    }

    const title = cleanText(rawTitle);
    const judge = cleanText(get('judge'));
    const clerk = cleanText(get('clerk'));
    const procuracy = cleanText(get('procuracy'));
    const note = cleanText(get('note'));
    const disputeDetail = cleanText(get('disputeDetail') || get('dispute'));
    const statusText = cleanText(get('statusText'));
    const formatText = cleanText(get('format'));
    const postponed = normKey(statusText).includes('hoan');

    const assessorsActual = getList('assessorsActual');
    const assessorsChosen = getList('assessorsChosen');
    const assessorsReserve = getList('assessorsReserve');

    const dedupeKey = [dateKey, time, normKey(room.label), kase.number].join('|');

    const doc = {
      dateKey,
      time,
      startAt: new Date(`${dateKey}T${time}:00+07:00`),

      campus: room.campus,
      roomName: room.roomName,
      roomLabel: room.label,
      roomTags: room.tags,
      isOnline: room.isOnline || normKey(formatText).includes('online'),

      title,
      caseNumber: kase.number,
      caseYear: kase.year,
      caseTypeCode: kase.code,
      caseType: kase.type,
      disputeDetail,
      disputeKey: normKey(disputeDetail),
      experienceReview: normKey(get('review')) === 'co',

      note,
      judge,
      clerk,
      procuracy,
      status: postponed ? 'postponed' : 'scheduled',
      statusText,

      assessorsActual,
      assessorsChosen,
      assessorsReserve,

      isRestricted: room.isJuvenile,

      // Chuỗi tìm kiếm công khai: KHÔNG chứa tên hội thẩm
      searchText: normKey(
        [title, kase.number, kase.type, disputeDetail, note, judge, clerk, room.label, procuracy, statusText].join(' '),
      ),
      // Chuỗi tìm kiếm riêng cho hội thẩm (chỉ dùng cho tài khoản quản trị)
      assessorSearch: normKey([...assessorsActual, ...assessorsChosen, ...assessorsReserve].join(' ')),

      dedupeKey,
    };

    if (seenKeys.has(dedupeKey)) {
      warnings.push({
        row: r,
        message: `Trùng hoàn toàn với dòng ${seenKeys.get(dedupeKey)} (cùng ngày, giờ, phòng, số hồ sơ) - dòng sau sẽ ghi đè dòng trước`,
      });
      const oldIdx = rows.findIndex((x) => x.dedupeKey === dedupeKey);
      if (oldIdx > -1) rows.splice(oldIdx, 1);
    }
    seenKeys.set(dedupeKey, r);

    const slot = [dateKey, time, room.label].join('|');
    if (!slotMap.has(slot)) slotMap.set(slot, new Set());
    slotMap.get(slot).add(kase.number);

    rows.push(doc);
  }

  // Cảnh báo phòng xử bị xếp 2 vụ khác nhau cùng giờ
  let conflicts = 0;
  for (const [slot, cases] of slotMap) {
    if (cases.size > 1) {
      conflicts += 1;
      if (conflicts <= 50) {
        const [d, t, roomLabel] = slot.split('|');
        warnings.push({ message: `Trùng lịch phòng: ${roomLabel} lúc ${t} ngày ${d} có ${cases.size} vụ (${[...cases].join(', ')})` });
      }
    }
  }

  const dates = [...new Set(rows.map((x) => x.dateKey))].sort();
  return {
    rows,
    errors,
    warnings,
    stats: {
      validRows: rows.length,
      errorRows: errors.length,
      warningCount: warnings.length,
      roomConflicts: conflicts,
      dateFrom: dates[0] || null,
      dateTo: dates[dates.length - 1] || null,
      dayCount: dates.length,
      dates,
      caseCodeCounts,
    },
  };
}

module.exports = { parseHearingExcel };