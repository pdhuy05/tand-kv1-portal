import type { Metadata } from "next";
import { site } from "@/config/site";
import WelcomeHome from "@/components/WelcomeHome";
import { getMenuLinks, type MenuLink } from "@/lib/navSettings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: { absolute: site.courtName } };

/** Luôn mở được trang chào ở /trang-chao (kể cả khi nó không phải trang chính) — dùng để xem thử trong Admin. */
export default async function WelcomePreviewPage() {
  let links: MenuLink[] = [];
  try { links = await getMenuLinks(); } catch { /* không có DB: vẫn hiện trang chào, không kèm lối tắt */ }
  return <WelcomeHome links={links} />;
}