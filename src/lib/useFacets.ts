"use client";

import { useEffect, useState } from "react";

export type Facets = {
  rooms: string[];
  caseTypes: { code: string; label: string; color?: string }[];
  judges: string[];
  clerks: string[];
  dateRange: { from: string | null; to: string | null };
  lastUpdated: string | null;
};

/* ============================================================
 *  Dùng chung MỘT lần gọi /api/hearings/facets cho mọi thành phần trong trang
 *  (dải "Bản tin" ở layout và trang tra cứu cùng cần dữ liệu này).
 *  - Hai nơi gọi cùng lúc → chỉ một request thật (dùng chung Promise đang chạy).
 *  - Kết quả được giữ 30 giây: chuyển trang qua lại, hoặc React StrictMode ở môi trường dev
 *    mount hai lần, đều không gọi lại.
 *  - Lỗi (vd bị giới hạn tốc độ) trả về null, không ghi dữ liệu lỗi vào giao diện.
 * ============================================================ */

const TTL = 30_000;
let cache: { at: number; data: Facets } | null = null;
let inflight: Promise<Facets | null> | null = null;

export function loadFacets(): Promise<Facets | null> {
  if (cache && Date.now() - cache.at < TTL) return Promise.resolve(cache.data);
  inflight ??= fetch("/api/hearings/facets")
    .then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.json() as Promise<Facets>;
    })
    .then((data) => {
      cache = { at: Date.now(), data };
      return data;
    })
    .catch(() => null)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function useFacets(): Facets | null {
  // Khởi tạo bằng null (không đọc cache) để HTML phía máy chủ và lần render đầu ở trình duyệt giống nhau.
  const [facets, setFacets] = useState<Facets | null>(null);
  useEffect(() => {
    let on = true;
    loadFacets().then((d) => {
      if (on && d) setFacets(d);
    });
    return () => {
      on = false;
    };
  }, []);
  return facets;
}