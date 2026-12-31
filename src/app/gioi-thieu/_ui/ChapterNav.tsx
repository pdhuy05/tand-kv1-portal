"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { site } from "@/config/site";
import { CHAPTERS, chapterNo, nextChapter, type ChapterId } from "@/app/gioi-thieu/_core/chapters";
import { goToChapter, scrollBehavior } from "@/app/gioi-thieu/_core/env";

const items = CHAPTERS.map((c) => [c.id, c.label] as const);

/**
 * Đầu trang nổi, tối giản: góc trái là quốc huy + tên cơ quan; góc phải là chương đang đọc, bảy số chương và vạch tiến độ.
 * Điện thoại: chỉ chương hiện tại + nút Menu mở danh sách số chương toàn màn hình.
 * Máy tính bảng (600–1023px hoặc màn cảm ứng): thêm THANH CHƯƠNG Ở ĐÁY màn hình (ô lớn, dễ chạm bằng ngón cái), ẩn menu trên cùng.
 * Chế độ quầy (tùy chọn): mở trang với ?kiosk (hoặc ?kiosk=90, số giây) thì sau thời gian không ai chạm, trang tự cuộn về đầu
 * và phát sự kiện "gt-reset" để các phần tương tác xóa lựa chọn của người trước. Không có ?kiosk thì không làm gì.
 */
export default function ChapterNav() {
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const lock = useRef(0);
  const bar = useRef<HTMLElement>(null);
  const [courtMain, ...rest] = site.courtName.split(/\s+-\s+/);
  const place = rest.join(" - ");

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const doc = document.documentElement, max = doc.scrollHeight - window.innerHeight;
      bar.current?.style.setProperty("--prog", String(max > 0 ? Math.min(1, window.scrollY / max) : 0));
      if (Date.now() < lock.current) return;
      let cur = 0;
      if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4) cur = items.length - 1;
      else items.forEach(([id], i) => { const e = document.getElementById(id); if (e && e.getBoundingClientRect().top <= window.innerHeight * 0.5) cur = i; });
      setActive(cur);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); if (raf) cancelAnimationFrame(raf); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("keydown", k);
    const prev = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", k); document.documentElement.style.overflow = prev; };
  }, [open]);

  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get("kiosk");
    if (raw === null) return;
    const sec = Math.max(20, Number(raw) || 120);
    let timer = 0, ignoreScrollUntil = 0;
    const idle = () => {
      ignoreScrollUntil = Date.now() + 1600;           // cuộn tự động không được tính là người dùng thao tác
      window.dispatchEvent(new Event("gt-reset"));
      setOpen(false);
      history.replaceState(null, "", window.location.pathname + window.location.search);
      window.scrollTo({ top: 0, behavior: scrollBehavior() });
    };
    const arm = (e?: Event) => {
      if (e?.type === "scroll" && Date.now() < ignoreScrollUntil) return;
      window.clearTimeout(timer);
      timer = window.setTimeout(idle, sec * 1000);
    };
    const evs = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart", "scroll"] as const;
    evs.forEach((ev) => window.addEventListener(ev, arm, { passive: true }));
    arm();
    return () => { window.clearTimeout(timer); evs.forEach((ev) => window.removeEventListener(ev, arm)); };
  }, []);

  const choose = (i: number) => { lock.current = Date.now() + 1200; setActive(i); setOpen(false); goToChapter(items[i][0]); };
  const no = (i: number) => chapterNo(items[i][0]);

  return (
    <>
    <header ref={bar} className="gt-top">
      <a href="/" className="gt-brand" aria-label="Về trang chủ">
        {site.logo && /* eslint-disable-next-line @next/next/no-img-element */ <img src={site.logo} alt="" width={40} height={40} />}
        <span><b>{courtMain}</b>{place && <i>{place}</i>}</span>
      </a>

      <nav aria-label="Các chương của trang" className="gt-nav">
        <p className="gt-nav__cur" aria-hidden><b>{no(active)}</b><span> — {items[active][1]}</span></p>
        <ol className="gt-nav__list">
          {items.map(([id, label], i) => (
            <li key={id}>
              <a href={`#${id}`} aria-current={i === active ? "true" : undefined} onClick={(e) => { e.preventDefault(); choose(i); }}>
                <b>{no(i)}</b><span className="gt-nav__tip">{label}</span>
              </a>
            </li>
          ))}
        </ol>
        <a href="#ho-so" className="gt-cta" onClick={(e) => { e.preventDefault(); choose(items.length - 1); }}>Nộp hồ sơ<i aria-hidden>→</i></a>
        <button type="button" className="gt-nav__btn" aria-expanded={open} aria-controls="gt-menu" onClick={() => setOpen(!open)}>
          <span>{open ? "Đóng" : "Menu"}</span><i aria-hidden />
        </button>
      </nav>
      <span className="gt-top__bar" aria-hidden />

      <div id="gt-menu" className="gt-menu" data-open={open} hidden={!open}>
        <ol>
          {items.map(([id, label], i) => (
            <li key={id}>
              <a href={`#${id}`} aria-current={i === active ? "true" : undefined} onClick={(e) => { e.preventDefault(); choose(i); }}>
                <b>{no(i)}</b><span> — {label}</span>
              </a>
            </li>
          ))}
        </ol>
      </div>
    </header>

    <nav aria-label="Chuyển chương" className="gt-dock" style={{ "--n": items.length } as CSSProperties}>
      {items.map(([id, label], i) => (
        <a key={id} href={`#${id}`} aria-current={i === active ? "true" : undefined} onClick={(e) => { e.preventDefault(); choose(i); }}>
          <b>{no(i)}</b><span>{label}</span>
        </a>
      ))}
    </nav>
    </>
  );
}

/** Liên kết "Tiếp theo" cuối mỗi chương: tự suy ra chương kế từ danh mục, không phải gõ số/tên lại. */
export function NextChapter({ from }: { from: ChapterId }) {
  const nx = nextChapter(from);
  if (!nx) return null;
  return (
    <a href={`#${nx.id}`} className="gt-next" onClick={(e) => { e.preventDefault(); goToChapter(nx.id); }}>
      <span className="gt-next__k">Tiếp theo</span>
      <span className="gt-next__t"><b>{chapterNo(nx.id)}</b> {nx.label}</span>
      <span className="gt-next__a" aria-hidden>↓</span>
    </a>
  );
}