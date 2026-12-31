import { authorize } from "@/lib/auth";
import { site } from "@/config/site";
import { getHiddenNavKeys, resolveHome, setHomeTarget, setNavHidden } from "@/lib/navSettings";

export const dynamic = "force-dynamic";

// GET: các mục cố định của menu + trạng thái ẩn/hiện + trang chính hiện tại
export async function GET(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  const [hiddenKeys, home] = await Promise.all([getHiddenNavKeys(), resolveHome()]);
  const hidden = new Set(hiddenKeys);
  return Response.json({
    items: site.nav.map((n) => ({ key: n.key, label: n.label, href: n.href, locked: !!n.locked, hidden: hidden.has(n.key) })),
    home,
  });
}

// PATCH: { key, hidden } — ẩn hoặc hiện một mục cố định
//        { home }        — chọn trang chính: "auto" | "welcome" | <key mục cố định> | "section:<key>"
export async function PATCH(req: Request) {
  const who = await authorize(req);
  if (!who.ok) return who.res;
  const body = await req.json().catch(() => null);

  if (typeof body?.home === "string") {
    if (!(await setHomeTarget(body.home))) {
      return Response.json({ error: "Trang chính không hợp lệ (mục không tồn tại hoặc chuyên mục đang tắt)." }, { status: 400 });
    }
    return Response.json({ ok: true, home: await resolveHome() });
  }

  if (typeof body?.key !== "string" || typeof body?.hidden !== "boolean") {
    return Response.json({ error: "Dữ liệu không hợp lệ." }, { status: 400 });
  }
  if (!(await setNavHidden(body.key, body.hidden))) {
    return Response.json({ error: "Mục này không tồn tại hoặc bị khóa, không ẩn được." }, { status: 400 });
  }
  return Response.json({ ok: true, home: await resolveHome() });
}