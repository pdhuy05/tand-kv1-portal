import { connectDB } from "@/lib/db";
import AppFlag from "@/models/AppFlag";
import Section from "@/models/Section";
import { site } from "@/config/site";

/**
 * Cài đặt thanh menu công khai và TRANG CHÍNH ("/").
 *
 * 1) Ẩn/hiện các mục CỐ ĐỊNH (site.nav): chỉ lưu danh sách mục đang ẨN (AppFlag "nav.hidden"), nên mục mới thêm
 *    vào site.nav mặc định HIỆN, và mục đã bị xóa khỏi code để lại khóa thừa cũng vô hại.
 *
 * 2) Trang chính (AppFlag "home.target"), một trong các giá trị:
 *      "auto"          : mục đầu tiên đang hiện trên menu; menu trống thì hiện trang chào (mặc định)
 *      "welcome"       : trang chào (logo + tên tòa án)
 *      "<key cố định>" : một mục trong site.nav, vd "lich-xet-xu", "ban-tin", "gioi-thieu"
 *      "section:<key>" : một chuyên mục linh hoạt đang bật, vd "section:niem-yet"
 */
const FLAG = "nav.hidden";
const HOME_FLAG = "home.target";
export const SECTION_PREFIX = "section:";

/** Khóa mục có thể ẩn được (không tính mục locked). */
const hideable = () => new Set(site.nav.filter((n) => !n.locked).map((n) => n.key));

export async function getHiddenNavKeys(): Promise<string[]> {
  await connectDB();
  const f = await AppFlag.findOne({ key: FLAG }).lean<{ value?: unknown }>();
  const ok = hideable();
  return Array.isArray(f?.value) ? (f.value as unknown[]).filter((k): k is string => typeof k === "string" && ok.has(k)) : [];
}

/** Đổi một mục. Dùng $addToSet/$pull nên hai quản trị bấm cùng lúc cũng không ghi đè nhau. Trả false nếu mục không hợp lệ/bị khóa. */
export async function setNavHidden(key: string, hidden: boolean): Promise<boolean> {
  if (!hideable().has(key)) return false;
  await connectDB();
  await AppFlag.updateOne({ key: FLAG }, hidden ? { $addToSet: { value: key } } : { $pull: { value: key } }, { upsert: hidden });
  return true;
}

/* ---------------- Menu đang hiện ---------------- */

export type MenuLink = { key: string; label: string; href: string };

/** Các mục đang hiện trên menu công khai, đúng thứ tự: cố định trước, linh hoạt sau. */
export async function getMenuLinks(): Promise<MenuLink[]> {
  await connectDB();
  const [hidden, sections] = await Promise.all([
    getHiddenNavKeys(),
    Section.find({ active: true }).sort({ order: 1, label: 1 }).select("key label").lean(),
  ]);
  const fixed = site.nav.filter((n) => n.locked || !hidden.includes(n.key));
  return [
    ...fixed.map((n) => ({ key: n.key, label: n.label, href: n.href })),
    ...(sections as unknown as { key: string; label: string }[]).map((s) => ({ key: SECTION_PREFIX + s.key, label: s.label, href: `/danh-muc/${s.key}` })),
  ];
}

/* ---------------- Trang chính ---------------- */

export type HomeResolution =
  | { kind: "welcome"; target: string }
  | { kind: "page"; target: string; href: string; label: string };

export async function getHomeTarget(): Promise<string> {
  await connectDB();
  const f = await AppFlag.findOne({ key: HOME_FLAG }).lean<{ value?: unknown }>();
  return typeof f?.value === "string" && f.value ? f.value : "auto";
}

/** Giá trị hợp lệ: auto, welcome, khóa mục cố định (href khác "/"), hoặc section:<key> của chuyên mục đang bật. */
async function isValidHomeTarget(target: string): Promise<boolean> {
  if (target === "auto" || target === "welcome") return true;
  if (site.nav.some((n) => n.key === target && n.href !== "/")) return true;
  if (target.startsWith(SECTION_PREFIX)) {
    const key = target.slice(SECTION_PREFIX.length);
    if (!key) return false;
    await connectDB();
    return !!(await Section.exists({ key, active: true }));
  }
  return false;
}

export async function setHomeTarget(target: string): Promise<boolean> {
  if (typeof target !== "string" || !(await isValidHomeTarget(target))) return false;
  await connectDB();
  await AppFlag.updateOne({ key: HOME_FLAG }, { $set: { value: target } }, { upsert: true });
  return true;
}

/** Trang khách thực sự thấy khi mở "/". Lựa chọn không còn hợp lệ (vd chuyên mục đã xóa/tắt) thì coi như "auto". */
export async function resolveHome(): Promise<HomeResolution> {
  const [target, links] = await Promise.all([getHomeTarget(), getMenuLinks()]);
  if (target === "welcome") return { kind: "welcome", target };

  const fixed = site.nav.find((n) => n.key === target && n.href !== "/");
  if (fixed) return { kind: "page", target, href: fixed.href, label: fixed.label };

  if (target.startsWith(SECTION_PREFIX)) {
    const key = target.slice(SECTION_PREFIX.length);
    const s = (await Section.findOne({ key, active: true }).select("key label").lean()) as unknown as { key: string; label: string } | null;
    if (s) return { kind: "page", target, href: `/danh-muc/${s.key}`, label: s.label };
  }

  // auto (hoặc lựa chọn cũ không còn dùng được): mục đầu tiên trên menu; menu trống → trang chào
  const first = links.find((l) => l.href !== "/");
  return first ? { kind: "page", target: "auto", href: first.href, label: first.label } : { kind: "welcome", target: "auto" };
}