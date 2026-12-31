"use client";

import { useEffect, useMemo, useState } from "react";

/**
 * Phân trang phía giao diện cho các danh sách quản trị.
 *
 *   const paging = usePaging(items, [10, 20, 50]);       // số dòng/trang, cái đầu là mặc định
 *   paging.pageItems.map(...)                            // chỉ render các dòng của trang hiện tại
 *   <Pagination p={paging} />                            // thanh chuyển trang
 *
 * `start` là vị trí (trong toàn bộ danh sách) của dòng đầu trang → dùng để giữ đúng chỉ số khi sắp xếp lên/xuống.
 * Đổi `resetKey` (vd bộ lọc) thì tự về trang 1. Xóa dòng cuối của trang cuối thì tự lùi về trang trước.
 */
export function usePaging<T>(items: T[], sizes: number[] = [10, 20, 50], resetKey: unknown = "") {
  const [pageSize, setPageSize] = useState(sizes[0]);
  const [page, setPage] = useState(1);
  const total = items.length;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const cur = Math.min(page, pageCount);
  const start = (cur - 1) * pageSize;
  const end = Math.min(total, start + pageSize);

  useEffect(() => {
    setPage(1);
  }, [resetKey, pageSize]);

  const pageItems = useMemo(() => items.slice(start, end), [items, start, end]);
  return { page: cur, setPage, pageCount, pageSize, setPageSize, sizes, total, start, end, pageItems };
}

export type Paging = ReturnType<typeof usePaging>;

/** Dãy số trang gọn: 1 … 4 5 [6] 7 8 … 20 */
function pageList(cur: number, count: number): (number | "…")[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const out: (number | "…")[] = [1];
  const from = Math.max(2, cur - 1);
  const to = Math.min(count - 1, cur + 1);
  if (from > 2) out.push("…");
  for (let i = from; i <= to; i++) out.push(i);
  if (to < count - 1) out.push("…");
  out.push(count);
  return out;
}

const navBtn =
  "inline-flex h-9 min-w-9 items-center justify-center border border-[var(--line)] bg-paper px-2.5 text-sm font-semibold transition-colors hover:bg-[var(--page)] disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-paper";

export default function Pagination({ p }: { p: Paging }) {
  // Danh sách ngắn hơn mức nhỏ nhất thì không cần thanh phân trang
  if (p.total <= Math.min(...p.sizes)) return null;
  const go = (n: number) => p.setPage(Math.min(p.pageCount, Math.max(1, n)));

  return (
    <nav aria-label="Phân trang" className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] bg-paper px-4 py-3 sm:px-5">
      <div className="flex flex-wrap items-center gap-3 text-sm text-[var(--muted)]">
        <p>
          Hiển thị <b className="text-[var(--ink)]">{p.start + 1}–{p.end}</b> / {p.total}
        </p>
        {p.sizes.length > 1 && (
        <label className="flex items-center gap-1.5">
          <span className="sr-only sm:not-sr-only">Dòng/trang</span>
          <select
            value={p.pageSize}
            onChange={(e) => p.setPageSize(Number(e.target.value))}
            className="h-9 border border-[var(--line)] bg-paper px-2 text-sm text-[var(--ink)] focus:border-[var(--brand)] focus:outline-none"
            aria-label="Số dòng mỗi trang"
          >
            {p.sizes.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
        )}
      </div>

      <div className="flex items-center gap-1">
        <button type="button" className={navBtn} onClick={() => go(1)} disabled={p.page === 1} aria-label="Trang đầu">«</button>
        <button type="button" className={navBtn} onClick={() => go(p.page - 1)} disabled={p.page === 1} aria-label="Trang trước">‹</button>
        {pageList(p.page, p.pageCount).map((n, i) =>
          n === "…" ? (
            <span key={`e${i}`} className="px-1 text-[var(--muted)]" aria-hidden>…</span>
          ) : (
            <button
              key={n}
              type="button"
              onClick={() => go(n)}
              aria-current={n === p.page ? "page" : undefined}
              aria-label={`Trang ${n}`}
              className={`${navBtn} ${n === p.page ? "!border-ink !bg-ink text-paper hover:!bg-ink" : ""}`}
            >
              {n}
            </button>
          ),
        )}
        <button type="button" className={navBtn} onClick={() => go(p.page + 1)} disabled={p.page === p.pageCount} aria-label="Trang sau">›</button>
        <button type="button" className={navBtn} onClick={() => go(p.pageCount)} disabled={p.page === p.pageCount} aria-label="Trang cuối">»</button>
      </div>
    </nav>
  );
}