"use client";

import { useEffect, useState } from "react";
import { useFacets } from "@/lib/useFacets";

type Facets = { dateRange: { from: string | null; to: string | null }; lastUpdated: string | null };
type Item = { id: string; text: string; href: string };

const vnDate = (key: string) => key.split("-").reverse().join("/");

/** Thay {tu_ngay} {den_ngay} {cap_nhat} bằng số liệu thật. Thiếu số liệu thì bỏ cả mục (không hiện chữ trống). */
function resolve(text: string, f: Facets | null): string | null {
  const map: Record<string, string | null> = {
    tu_ngay: f?.dateRange.from ? vnDate(f.dateRange.from) : null,
    den_ngay: f?.dateRange.to ? vnDate(f.dateRange.to) : null,
    cap_nhat: f?.lastUpdated ? new Date(f.lastUpdated).toLocaleDateString("vi-VN") : null,
  };
  let missing = false;
  const out = text.replace(/\{(tu_ngay|den_ngay|cap_nhat)\}/g, (_, k: string) => {
    if (map[k] == null) missing = true;
    return map[k] ?? "";
  });
  return missing ? null : out;
}

/** Dải "Bản tin" chạy ngang. Nội dung do quản trị nhập ở /admin/ticker.
 *  Mục có link → bấm được (link trong trang mở cùng tab, link ngoài mở tab mới). Mục không có link → chỉ để đọc. */
export default function Ticker() {
  const [items, setItems] = useState<Item[] | null>(null);
  const facets = useFacets();

  useEffect(() => {
    fetch("/api/ticker").then((r) => r.json()).then((d) => setItems(d.items)).catch(() => {});
  }, []);

  const parts = (items ?? [])
    .map((it) => ({ ...it, label: resolve(it.text, facets) }))
    .filter((it): it is Item & { label: string } => it.label !== null);
  if (parts.length === 0) return null;

  const group = (hidden: boolean) => (
    <ul className="flex shrink-0 items-center" aria-hidden={hidden || undefined}>
      {parts.map((p) => {
        const ext = /^https?:\/\//i.test(p.href);
        return (
          <li key={p.id} className="flex items-center whitespace-nowrap px-6 font-mono text-xs uppercase tracking-widest">
            <span className="mr-3 inline-block h-1.5 w-1.5 bg-accent" aria-hidden />
            {p.href ? (
              <a
                href={p.href}
                tabIndex={hidden ? -1 : undefined}
                {...(ext ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                className="underline decoration-accent decoration-2 underline-offset-4 transition-colors hover:text-accent"
              >
                {p.label}
                <span aria-hidden className="ml-1.5 text-accent">{ext ? "↗" : "→"}</span>
              </a>
            ) : (
              <span>{p.label}</span>
            )}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="ticker flex overflow-hidden border-b border-ink bg-ink text-paper" role="region" aria-label="Bản tin nhanh">
      <span className="z-10 flex shrink-0 items-center bg-accent px-4 py-2 font-mono text-xs font-medium uppercase tracking-widest text-paper">
        Bản tin
      </span>
      <div className="flex min-w-0 flex-1 overflow-hidden py-2">
        <div className="ticker-track flex w-max">
          {group(false)}
          {group(true)}
        </div>
      </div>
    </div>
  );
}