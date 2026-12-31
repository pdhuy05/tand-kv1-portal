import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { site } from "@/config/site";
import WelcomeHome from "@/components/WelcomeHome";
import { getMenuLinks, resolveHome, type MenuLink } from "@/lib/navSettings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: site.courtName } };

type SP = Record<string, string | string[] | undefined>;

/**
 * Trang chủ "/": không còn gắn cứng với Lịch xét xử.
 * Quản trị chọn trang chính ở Admin → "Menu & chuyên mục":
 *   - một mục menu (cố định hoặc chuyên mục) → "/" chuyển thẳng tới trang đó (giữ nguyên ?bộ-lọc nếu có);
 *   - trang chào → hiện logo + tên tòa án tại chỗ;
 *   - tự động → mục đầu tiên trên menu; ẩn hết menu thì hiện trang chào.
 */
export default async function HomePage({ searchParams }: { searchParams?: Promise<SP> }) {
  let dest: string | null = null;
  let links: MenuLink[] = [];
  try {
    const home = await resolveHome();
    if (home.kind === "page") dest = home.href;
    else links = await getMenuLinks();
  } catch {
    // Mất kết nối cơ sở dữ liệu: vẫn mở được cổng bằng mục đầu tiên trong cấu hình
    dest = site.nav.find((n) => n.href !== "/")?.href ?? null;
  }

  if (dest) {
    const sp = (await searchParams) ?? {};
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) for (const x of Array.isArray(v) ? v : v === undefined ? [] : [v]) qs.append(k, x);
    const q = qs.toString();
    redirect(q ? `${dest}?${q}` : dest);
  }
  return <WelcomeHome links={links} />;
}