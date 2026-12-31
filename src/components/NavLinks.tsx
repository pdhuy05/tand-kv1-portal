"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { site } from "@/config/site";

type Section = { key: string; label: string };

/** Menu chính kiểu mục lục báo in. Mục đang chọn đảo màu (nền mực, chữ giấy).
 *  Các mục cố định trong site.ts có thể được quản trị ẩn/hiện (trừ mục locked; ẩn hết thì "/" hiện trang chào) ở /admin/sections.
 *  Ngoài các mục cấu hình sẵn trong site.ts, menu còn tự nạp thêm các "Danh mục nội dung"
 *  (vd Niêm yết, Thông báo...) do quản trị viên tạo ở /admin/sections — không cần sửa code.
 *  Trên điện thoại: nút hamburger 44px mở danh sách dọc. */
export default function NavLinks() {
  const pathname = usePathname();
  const [sections, setSections] = useState<Section[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [ready, setReady] = useState(false); // chưa biết mục nào bị ẩn thì giữ chỗ nhưng chưa hiện, tránh nháy
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let cancelled = false;
    // Lần sau vào trang: dùng ngay kết quả lần trước (nếu có) để menu hiện tức thì, rồi cập nhật theo máy chủ.
    try {
      const c = JSON.parse(sessionStorage.getItem("nav_cache") || "null");
      if (c && Array.isArray(c.hidden) && Array.isArray(c.items)) {
        setHidden(c.hidden);
        setSections(c.items);
        setReady(true);
      }
    } catch {}
    fetch("/api/sections")
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const items = Array.isArray(d.items) ? d.items : [];
        const hid = Array.isArray(d.hidden) ? d.hidden : [];
        setSections(items);
        setHidden(hid);
        try { sessionStorage.setItem("nav_cache", JSON.stringify({ items, hidden: hid })); } catch {}
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setReady(true); });
    return () => {
      cancelled = true;
    };
  }, []);

  // Đóng menu di động mỗi khi chuyển trang
  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const shown = [...site.nav.filter((n) => n.locked || !hidden.includes(n.key)), ...sections.map((s) => ({ label: s.label, href: `/danh-muc/${s.key}` }))];
  // Quản trị đã ẩn hết mục: chỉ còn một ô "Trang chủ" để khách quay về trang chào.
  const items = ready && shown.length === 0 ? [{ label: "Trang chủ", href: "/" }] : shown;

  // So khớp chính xác đường dẫn hoặc đường dẫn con thật sự (có dấu "/" ngăn cách),
  // tránh trường hợp "/danh-muc/test" khớp nhầm với "/danh-muc/test-2".
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`));

  const linkCls = (active: boolean) =>
    `block min-h-[44px] whitespace-nowrap px-5 py-3 font-mono text-xs uppercase tracking-widest transition-colors duration-200 ${
      active ? "bg-ink text-paper" : "text-ink hover:text-accent"
    }`;

  return (
    <div className="mx-auto max-w-screen-xl px-4">
      {/* Điện thoại */}
      <div className="flex items-center justify-between md:hidden">
        <span className="font-mono text-xs uppercase tracking-widest">Chuyên mục</span>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-controls="main-menu-mobile"
          aria-label={open ? "Đóng menu" : "Mở menu"}
          className="flex h-11 w-11 items-center justify-center border-l border-ink transition-colors duration-200 hover:bg-ink hover:text-paper"
        >
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} className="h-6 w-6" aria-hidden>
            {open ? <path d="M5 5l10 10M15 5 5 15" /> : <path d="M3 5.5h14M3 10h14M3 14.5h14" />}
          </svg>
        </button>
      </div>
      {open && (
        <ul id="main-menu-mobile" className="border-t border-ink md:hidden">
          {items.map((n) => (
            <li key={n.href} className="border-b border-rule last:border-b-0">
              <Link href={n.href} aria-current={isActive(n.href) ? "page" : undefined} className={linkCls(isActive(n.href))}>
                {n.label}
              </Link>
            </li>
          ))}
        </ul>
      )}

      {/* Máy tính bảng / máy tính: các cột ngăn bằng kẻ dọc */}
      <ul className={`hidden overflow-x-auto md:flex ${ready ? "" : "invisible"}`}>
        {items.map((n, i) => (
          <li key={n.href} className={`${i === 0 ? "border-l" : ""} border-r border-ink`}>
            <Link href={n.href} aria-current={isActive(n.href) ? "page" : undefined} className={linkCls(isActive(n.href))}>
              {n.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}