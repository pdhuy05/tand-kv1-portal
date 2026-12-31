/* eslint-disable */
const { normKey, escapeRegExp } = require("./normalize");

const YMD = /^\d{4}-\d{2}-\d{2}$/;
const RESTRICTED_MODE = process.env.HIDE_RESTRICTED === "hide" ? "hide" : "mask";

/** Dựng bộ lọc MongoDB từ URLSearchParams */
function buildFilter(sp, admin) {
  const filter = {};
  const and = [];
  const get = (k) => (sp.get(k) || "").trim();

  const from = get("from");
  const to = get("to");
  if (YMD.test(from) || YMD.test(to)) {
    filter.dateKey = {};
    if (YMD.test(from)) filter.dateKey.$gte = from;
    if (YMD.test(to)) filter.dateKey.$lte = to;
  }
  if (get("campus")) filter.campus = get("campus");
  if (get("room")) filter.roomLabel = get("room");
  if (get("type")) filter.caseTypeCode = get("type").toUpperCase();
  if (get("judge")) filter.judge = get("judge");
  if (get("clerk")) filter.clerk = get("clerk");
  if (["scheduled", "postponed"].includes(get("status"))) filter.status = get("status");
  if (get("online") === "1") filter.isOnline = true;

  const tokens = normKey(get("q").slice(0, 100)).split(" ").filter(Boolean).slice(0, 8);
  tokens.forEach((t) => and.push({ searchText: new RegExp(escapeRegExp(t)) }));

  if (admin && get("assessor")) {
    normKey(get("assessor")).split(" ").filter(Boolean).slice(0, 6)
      .forEach((t) => and.push({ assessorSearch: new RegExp(escapeRegExp(t)) }));
  }

  // Công khai: vụ án hạn chế không tìm thấy được bằng từ khóa (chống dò tên đương sự)
  if (!admin && (tokens.length || RESTRICTED_MODE === "hide")) filter.isRestricted = { $ne: true };

  if (and.length) filter.$and = and;
  return filter;
}

function toOutput(doc, admin) {
  const { searchText, assessorSearch, dedupeKey, __v, ...rest } = doc;
  if (admin) return rest;
  const { assessorsActual, assessorsChosen, assessorsReserve, importBatchId, ...pub } = rest;
  if (pub.isRestricted) {
    pub.title = "Vụ án không công khai";
    pub.caseNumber = "—";
    pub.disputeDetail = "";
    pub.disputeKey = "";
    pub.note = "";
  }
  return pub;
}

module.exports = { buildFilter, toOutput };