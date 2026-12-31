import type { Metadata } from "next";
import Link from "next/link";
import { Nunito_Sans } from "next/font/google";
import "./globals.css";
import { site } from "@/config/site";
import NavLinks from "@/components/NavLinks";
import Ticker from "@/components/Ticker";
import EditionLine from "@/components/EditionLine";
import BackToTop from "@/components/BackToTop";
import SiteChrome from "@/components/SiteChrome";

// Phông chữ nạp qua next/font (tự host, không chặn hiển thị). "vietnamese" bắt buộc để không mất dấu tiếng Việt.
// Nunito Sans là phông biến thiên (variable): không khai báo weight để dùng được mọi độ đậm 200–1000 chỉ với một tệp.
const nunito = Nunito_Sans({ subsets: ["latin", "vietnamese"], style: ["normal", "italic"], variable: "--font-nunito", display: "swap" });

export const metadata: Metadata = {
  // Trang chủ dùng tiêu đề mặc định; các trang khác chỉ cần đặt tên riêng, ví dụ title: "Giới thiệu" → "Giới thiệu - TAND Khu vực 1 TP. Hồ Chí Minh"
  title: { default: `${site.pageTitle} - ${site.courtName}`, template: `%s - ${site.shortName}` },
  description: site.pageSubtitle,
};

/** Quốc huy Tòa án: giữ nguyên màu (biểu tượng chính thức, không đổi sang xám).
 *  Dùng ảnh PNG nền trong suốt nên đặt thẳng lên giấy hoặc nền đen đều được.
 *  Chiều cao đặt bằng class; bề rộng tự theo tỉ lệ ảnh. */
function Logo({ className = "", framed = false }: { className?: string; framed?: boolean }) {
  if (!site.logo) return null;
  const img = (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={site.logo} alt="Quốc huy Tòa án nhân dân" className={`w-auto shrink-0 object-contain ${className}`} />
  );
  // Trên nền đen (chân trang): đặt trong ô viền xám, không tô nền.
  return framed ? <span className="inline-block shrink-0 border border-neutral-600 p-2">{img}</span> : img;
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  // Tên tòa án dạng "TÒA ÁN … - THÀNH PHỐ …" tách thành 2 dòng: tên chính khổ lớn + địa bàn nhỏ hơn.
  const [courtMain, ...courtRest] = site.courtName.split(/\s+-\s+/);
  const courtPlace = courtRest.join(" - ");

  // suppressHydrationWarning trên <html>/<body>: tiện ích trình duyệt (dịch trang của Google, chế độ tối, v.v.) hay thêm class/thuộc tính
  // vào hai thẻ này trước khi React chạy, gây cảnh báo hydration giả. Chỉ bỏ qua cảnh báo ở đúng hai thẻ này, không ảnh hưởng phần còn lại.
  return (
    <html lang="vi" suppressHydrationWarning className={nunito.variable}>
      <body suppressHydrationWarning className="flex min-h-screen flex-col">
        <a href="#noi-dung" className="sr-only z-50 bg-ink px-4 py-2 font-mono text-xs uppercase tracking-widest text-paper focus:not-sr-only focus:absolute focus:left-2 focus:top-2">
          Bỏ qua, tới nội dung
        </a>

        {/* Trang toàn màn hình (vd /ban-tin) tự ẩn đầu báo, menu, dải chạy ngang và chân trang */}
        <SiteChrome
          top={
            <>
        {/* ---------- Đầu báo (masthead) — logo + tên tòa cùng một hàng, khoảng thở rộng, phân cấp chữ rõ ---------- */}
        <header>
          <div className="mx-auto max-w-screen-xl px-4 sm:px-6">
            {/* Dải ngày tháng: nhỏ, màu nhạt để không cạnh tranh với tên tòa */}
            <div className="border-b border-rule py-2">
              <EditionLine place={site.edition.place} />
            </div>
            <Link href="/" aria-label="Về trang chủ" className="flex items-center gap-4 py-4 sm:gap-6 sm:py-6 lg:gap-8">
              <Logo className="h-14 sm:h-20 lg:h-24" />
              <div className="self-stretch border-l border-ink" aria-hidden />
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-neutral-600 sm:text-xs">{site.portalName}</p>
                <h2 className="mt-1.5 font-serif lining-nums text-xl font-black leading-[1.15] tracking-tight sm:mt-2 sm:text-3xl lg:text-4xl">{courtMain}</h2>
                {courtPlace && <p className="mt-1 font-serif text-sm italic text-neutral-700 sm:mt-1.5 sm:text-lg lg:text-xl">{courtPlace}</p>}
              </div>
            </Link>
          </div>
          {/* Kẻ đôi dưới đầu báo */}
          <div className="border-t-[3px] border-ink" />
          <div className="mt-[2px] border-t border-ink" />
        </header>

        <nav className="sticky top-0 z-40 border-b border-ink bg-paper/90" aria-label="Menu chính">
          <NavLinks />
        </nav>
        <Ticker />
            </>
          }
          bottom={
            <>
        {/* ---------- Chân trang: khối đảo màu ---------- */}
        <footer className="mt-16 bg-ink text-paper">
          <div className="mx-auto grid max-w-screen-xl grid-cols-1 md:grid-cols-12">
            <div className="flex items-start gap-3 border-b border-neutral-600 p-6 md:col-span-5 md:border-b-0 md:border-r">
              <Logo framed className="h-16" />
              <div>
                <p className="font-mono text-xs uppercase tracking-widest text-neutral-400">{site.portalName}</p>
                <p className="mt-1 font-serif text-xl font-bold leading-tight">{site.courtName}</p>
              </div>
            </div>
            <address className="space-y-1 p-6 text-sm not-italic md:col-span-7">
              <p>{site.address}</p>
              <p>{site.phone}</p>
              <p>{site.email}</p>
            </address>
          </div>
          <div className="border-t border-neutral-600">
            <div className="mx-auto flex max-w-screen-xl flex-col gap-1 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="font-mono text-[11px] uppercase tracking-widest text-neutral-400">{site.edition.footer}</p>
              <p className="text-sm sm:whitespace-nowrap">{site.copyright}</p>
            </div>
          </div>
        </footer>
              <BackToTop />
            </>
          }
        >
          {children}
        </SiteChrome>
      </body>
    </html>
  );
}