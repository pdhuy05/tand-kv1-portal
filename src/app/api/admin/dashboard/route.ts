import { connectDB } from "@/lib/db";
import { authorize } from "@/lib/auth";
import Hearing from "@/models/Hearing";
import ImportBatch from "@/models/ImportBatch";
import CaseCategory from "@/models/CaseCategory";
import Section from "@/models/Section";
import Posting from "@/models/Posting";
import BulletinCategory from "@/models/BulletinCategory";
import BulletinCard from "@/models/BulletinCard";
import BulletinScreen from "@/models/BulletinScreen";
import TickerItem from "@/models/TickerItem";

export const dynamic = "force-dynamic";

const TZ = "Asia/Ho_Chi_Minh";
const ONLINE_MS = 60_000; // trùng với trang Màn hình TV: quá 60 giây không báo = ngoại tuyến
const DAY = 86_400_000;
const WEEK = 7 * DAY;

/** "YYYY-MM-DD" theo giờ Việt Nam (dateKey của lịch xét xử cũng theo giờ VN). */
const dateKeyOf = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);

const addDays = (key: string, n: number) => {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};

/** Đếm số bản ghi tạo mới theo từng tuần trong 5 tuần gần nhất (cũ → mới), để vẽ sparkline. */
function weeklyTrend(dates: (Date | string | undefined)[], nowMs: number) {
  const out = [0, 0, 0, 0, 0];
  for (const d of dates) {
    if (!d) continue;
    const k = Math.floor((nowMs - new Date(d).getTime()) / WEEK);
    if (k >= 0 && k < 5) out[4 - k]++;
  }
  return out;
}

type Id = { _id: unknown };
type CatLean = { code: string; label: string; color: string; active: boolean };
type PostingLean = { active: boolean; pinned: boolean; expiresAt?: Date | null; createdAt?: Date };
type BCatLean = { key: string; label: string; active: boolean };
type BCardLean = { categoryKey: string; active: boolean; createdAt?: Date };
type ScreenLean = Id & {
  deviceId: string;
  name: string;
  mode: "manual" | "auto";
  slideMode?: "off" | "mix" | "only";
  lastSeenAt: Date | null;
  tabs?: unknown[];
  slides?: { active?: boolean }[];
};

export async function GET(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  await connectDB();

  const now = new Date();
  const nowMs = now.getTime();
  const today = dateKeyOf(now);
  const winFrom = addDays(today, -6); // cửa sổ biểu đồ: 6 ngày trước → 7 ngày tới (14 ngày)
  const winTo = addDays(today, 7);
  const inWindow = { dateKey: { $gte: winFrom, $lte: winTo } };

  const [
    total, todayCount, next7, postponedUpcoming,
    dayAgg, typeAgg, upcoming,
    imports, cats,
    sections, postings,
    bCats, bCards, screens, ticker,
  ] = await Promise.all([
    Hearing.countDocuments({}),
    Hearing.countDocuments({ dateKey: today }),
    Hearing.countDocuments({ dateKey: { $gt: today, $lte: addDays(today, 7) } }),
    Hearing.countDocuments({ dateKey: { $gte: today }, status: "postponed" }),
    Hearing.aggregate([{ $match: inWindow }, { $group: { _id: { d: "$dateKey", s: "$status" }, n: { $sum: 1 } } }]),
    Hearing.aggregate([{ $match: inWindow }, { $group: { _id: "$caseTypeCode", n: { $sum: 1 } } }, { $sort: { n: -1 } }]),
    Hearing.find({ dateKey: { $gte: today } })
      .sort({ dateKey: 1, time: 1, roomLabel: 1 })
      .limit(8)
      .select("dateKey time roomLabel caseNumber caseTypeCode title judge status isOnline isRestricted")
      .lean(),
    ImportBatch.find().sort({ createdAt: -1 }).limit(5).lean(),
    CaseCategory.find().select("code label color active").lean<CatLean[]>(),
    Section.find().select("active").lean<{ active: boolean }[]>(),
    Posting.find().select("active pinned expiresAt createdAt").lean<PostingLean[]>(),
    BulletinCategory.find().sort({ order: 1 }).select("key label active").lean<BCatLean[]>(),
    BulletinCard.find().select("categoryKey active createdAt").lean<BCardLean[]>(),
    BulletinScreen.find().sort({ createdAt: 1 }).select("deviceId name mode slideMode lastSeenAt tabs slides").lean<ScreenLean[]>(),
    TickerItem.find().select("active").lean<{ active: boolean }[]>(),
  ]);

  // ---- Lịch xét xử: 14 ngày ----
  const dayMap = new Map<string, { scheduled: number; postponed: number }>();
  for (const r of dayAgg as { _id: { d: string; s: string }; n: number }[]) {
    const cur = dayMap.get(r._id.d) || { scheduled: 0, postponed: 0 };
    if (r._id.s === "postponed") cur.postponed += r.n;
    else cur.scheduled += r.n;
    dayMap.set(r._id.d, cur);
  }
  const days = Array.from({ length: 14 }, (_, i) => {
    const date = addDays(winFrom, i);
    return { date, ...(dayMap.get(date) || { scheduled: 0, postponed: 0 }) };
  });
  const trend5 = [-2, -1, 0, 1, 2].map((o) => {
    const d = dayMap.get(addDays(today, o));
    return d ? d.scheduled + d.postponed : 0;
  });

  const catMap = new Map(cats.map((c) => [c.code, c]));
  const types = (typeAgg as { _id: string | null; n: number }[]).map((t) => {
    const code = t._id || "—";
    const c = t._id ? catMap.get(t._id) : undefined;
    return { code, label: c?.label || code, count: t.n };
  });

  // ---- Niêm yết ----
  const activePostings = postings.filter((p) => p.active && (!p.expiresAt || new Date(p.expiresAt).getTime() > nowMs));
  const expiringSoon = postings.filter((p) => p.active && p.expiresAt && new Date(p.expiresAt).getTime() > nowMs && new Date(p.expiresAt).getTime() <= nowMs + WEEK).length;
  const expired = postings.filter((p) => p.active && p.expiresAt && new Date(p.expiresAt).getTime() <= nowMs).length;

  // ---- Bản tin ----
  const activeCards = bCards.filter((c) => c.active);
  const perCategory = bCats.map((c) => ({ key: c.key, label: c.label, active: c.active, count: activeCards.filter((x) => x.categoryKey === c.key).length }));

  // ---- Màn hình TV ----
  const screenItems = screens.map((s) => ({
    id: String(s._id),
    name: s.name || s.deviceId,
    online: !!s.lastSeenAt && nowMs - new Date(s.lastSeenAt).getTime() < ONLINE_MS,
    mode: s.mode,
    slideMode: s.slideMode || "off",
    lastSeenAt: s.lastSeenAt,
    tabs: s.tabs?.length || 0,
    slides: (s.slides || []).filter((x) => x.active !== false).length,
  }));

  return Response.json({
    serverNow: nowMs,
    today,
    hearings: { total, today: todayCount, next7, postponedUpcoming, trend5, days, types, upcoming },
    imports: imports.map((b: Record<string, unknown>) => ({
      id: String(b._id), filename: b.filename, mode: b.mode, inserted: b.inserted, updated: b.updated,
      deleted: b.deleted, errorRows: b.errorRows, createdAt: b.createdAt,
    })),
    caseCategories: { total: cats.length, active: cats.filter((c) => c.active).length },
    sections: { total: sections.length, active: sections.filter((s) => s.active).length },
    postings: {
      total: postings.length, active: activePostings.length, pinned: postings.filter((p) => p.pinned).length,
      expiringSoon, expired, trend5: weeklyTrend(postings.map((p) => p.createdAt), nowMs),
    },
    bulletin: {
      categories: { total: bCats.length, active: bCats.filter((c) => c.active).length },
      cards: { total: bCards.length, active: activeCards.length, trend5: weeklyTrend(bCards.map((c) => c.createdAt), nowMs) },
      perCategory,
    },
    ticker: { total: ticker.length, active: ticker.filter((t) => t.active).length },
    screens: { total: screenItems.length, online: screenItems.filter((s) => s.online).length, items: screenItems },
  });
}