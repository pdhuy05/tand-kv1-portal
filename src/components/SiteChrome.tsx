"use client";

import { usePathname } from "next/navigation";

/**
 * Các trang toàn màn hình: không hiện đầu báo, menu, dải chạy ngang và chân trang của cổng công khai.
 *  - /ban-tin : màn hình TV.
 *  - /        : trang chào (chỉ hiện khi quản trị chọn nó làm trang chính; nếu không thì "/" chuyển hướng ngay).
 *  - /admin   : khu quản trị đã có thanh trên và menu riêng (AdminShell), không cần thêm đầu báo công khai.
 */
const FULLSCREEN_PATHS = ["/", "/trang-chao", "/ban-tin", "/admin", "/gioi-thieu"];

export default function SiteChrome({ top, bottom, children }: { top: React.ReactNode; bottom: React.ReactNode; children: React.ReactNode }) {
  const pathname = usePathname() || "";
  const full = FULLSCREEN_PATHS.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (full) return <div id="noi-dung" className="flex-1">{children}</div>;
  return (
    <>
      {top}
      <div id="noi-dung" className="flex-1">
        {children}
      </div>
      {bottom}
    </>
  );
}