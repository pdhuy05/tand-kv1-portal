import { site } from "@/config/site";
import EditionLine from "@/components/EditionLine";
import type { MenuLink } from "@/lib/navSettings";
import "./welcome.css";

/**
 * Trang chào: vừa khít MỘT màn hình (không cuộn), khung viền kép kiểu bằng khen, quốc huy trên quầng sáng dịu,
 * tên tòa án cỡ lớn. Hiện ở "/" khi quản trị chọn "Trang chào" làm trang chính, hoặc khi đã ẩn hết mục menu.
 * Còn mục trên menu → có hàng lối tắt; menu trống → chỉ có logo + tên + dòng ghi chú.
 * Chữ lấy hết từ src/config/site.ts (site.welcome, site.courtName, site.portalName...).
 */
export default function WelcomeHome({ links }: { links: MenuLink[] }) {
  const [courtMain, ...courtRest] = site.courtName.split(/\s+-\s+/);
  const courtPlace = courtRest.join(" - ");

  return (
    <main className="wl" id="noi-dung-chao">
      {/* Khung viền kép + bốn góc đỏ */}
      <div className="wl-frame" aria-hidden>
        <i className="wl-corner wl-corner--tl" /><i className="wl-corner wl-corner--tr" />
        <i className="wl-corner wl-corner--bl" /><i className="wl-corner wl-corner--br" />
      </div>

      <header className="wl-top">
        <EditionLine place={site.edition.place} />
      </header>

      <section className="wl-stage" aria-labelledby="wl-title">
        {site.logo && (
          <div className="wl-emblem">
            <span className="wl-halo" aria-hidden />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={site.logo} alt="Quốc huy Tòa án nhân dân" />
          </div>
        )}

        <p className="wl-portal">{site.portalName}</p>
        <h1 id="wl-title" className="wl-court">{courtMain}</h1>
        {courtPlace && <p className="wl-place">{courtPlace}</p>}

        <div className="wl-rule" aria-hidden><i /><b /><i /></div>

        {links.length > 0 ? (
          <nav className="wl-links" aria-label={site.welcome.menuTitle}>
            <ul>
              {links.map((l, i) => (
                <li key={l.key} style={{ "--i": i } as React.CSSProperties}>
                  <a href={l.href}>
                    <span className="wl-num">{String(i + 1).padStart(2, "0")}</span>
                    <span className="wl-label">{l.label}</span>
                    <span className="wl-arrow" aria-hidden>→</span>
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : (
          <p className="wl-note">{site.welcome.note}</p>
        )}
      </section>

      <footer className="wl-foot">
        <address>
          <span>{site.address}</span>
          <span className="wl-dot" aria-hidden>•</span>
          <span>{site.phone}</span>
          <span className="wl-dot" aria-hidden>•</span>
          <span>{site.email}</span>
        </address>
        <p className="wl-copy">{site.copyright}</p>
      </footer>
    </main>
  );
}