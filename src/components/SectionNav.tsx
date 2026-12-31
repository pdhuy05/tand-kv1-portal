"use client";

import { useEffect, useRef, useState } from "react";

type Item = readonly [id: string, label: string];

/** Mục lục dính đầu trang có "đèn báo vị trí" (scroll-spy):
 *  mục đang đọc chuyển đỏ + gạch chân dày + số thứ tự đậm, tự cập nhật khi cuộn.
 *  Bấm mục nào thì mục đó sáng ngay, không nhấp nháy các mục trung gian khi trang đang trượt. */
export default function SectionNav({ items }: { items: readonly Item[] }) {
  const [active, setActive] = useState(items[0][0]);
  const lockUntil = useRef(0);
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const OFFSET = 140; // chiều cao 2 thanh dính + khoảng thở
    let raf = 0;
    const update = () => {
      raf = 0;
      if (Date.now() < lockUntil.current) return;
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let current = items[0][0];
      if (atBottom) current = items[items.length - 1][0];
      else {
        for (const [id] of items) {
          const el = document.getElementById(id);
          if (el && el.getBoundingClientRect().top <= OFFSET) current = id;
        }
      }
      setActive(current);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [items]);

  // Trên điện thoại thanh cuộn ngang: tự đưa mục đang chọn vào giữa tầm nhìn
  useEffect(() => {
    const li = listRef.current?.querySelector<HTMLElement>('[aria-current="true"]');
    const box = listRef.current?.parentElement;
    if (li && box) box.scrollTo({ left: li.offsetLeft - box.clientWidth / 2 + li.clientWidth / 2, behavior: "smooth" });
  }, [active]);

  return (
    <nav aria-label="Mục lục trang" className="sticky top-[45px] z-30 -mx-4 overflow-x-auto border-y border-ink bg-paper px-4 sm:-mx-6 sm:px-6">
      <ul ref={listRef} className="flex min-w-max gap-1">
        {items.map(([id, label], i) => {
          const on = id === active;
          return (
            <li key={id}>
              <a
                href={`#${id}`}
                aria-current={on ? "true" : undefined}
                onClick={() => { setActive(id); lockUntil.current = Date.now() + 900; }}
                className={`relative block px-4 py-3 font-mono text-xs uppercase tracking-widest transition-colors duration-200 ${on ? "font-bold text-accent" : "hover:text-accent"}`}
              >
                <span className={`mr-2 ${on ? "text-accent" : "text-neutral-400"}`}>{String(i + 1).padStart(2, "0")}</span>
                {label}
                {/* Vạch đỏ dưới chân mục đang chọn */}
                <span aria-hidden className={`absolute inset-x-0 bottom-0 h-[3px] origin-left bg-accent transition-transform duration-300 ${on ? "scale-x-100" : "scale-x-0"}`} />
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}