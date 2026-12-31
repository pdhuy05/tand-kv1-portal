"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Filter, Kind, SouthApi } from "./south-scene";
import { canWebGL2, isSmallScreen, prefersReducedMotion } from "@/app/gioi-thieu/_core/env";

export type { Kind };

/** Có thể vẽ bản đồ 3D không (WebGL2). Dùng để quyết định hiện nút "Bản đồ 3D" hay chỉ giữ danh sách. */
export const canMap3D = canWebGL2;

type Props = {
  names: readonly string[];
  kinds: Record<string, Kind>;
  home: string;
  filter: Filter;
  selected: string | null;
  onPick: (name: string | null) => void;
  onFail: () => void;
};

/**
 * Bản đồ 3D phía Nam: canvas WebGL + nhãn là NÚT HTML thật (tên tỉnh) đặt chồng lên, vị trí do cảnh 3D cập nhật mỗi khung hình.
 * Kéo để xoay (chuột: kéo ngang/dọc; cảm ứng: kéo ngang, kéo dọc vẫn cuộn trang). Chỉ vẽ khi đang nằm trong màn hình.
 */
export default function SouthMap({ names, kinds, home, filter, selected, onPick, onFail }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const api = useRef<SouthApi | null>(null);
  const labels = useRef<Record<string, HTMLButtonElement | null>>({});
  const hsEl = useRef<HTMLButtonElement>(null);
  const tsEl = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  const [top, setTop] = useState(false);
  const cb = useRef({ pick: onPick, hover: setHover, fail: onFail });
  cb.current = { pick: onPick, hover: setHover, fail: onFail };
  const stableKinds = useMemo(() => kinds, [JSON.stringify(kinds)]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = stage.current!, canvas = cv.current!;
    if (!canWebGL2()) { cb.current.fail(); return; }
    let alive = true, world: SouthApi | null = null, inView = false;
    const reduce = prefersReducedMotion();
    const small = isSmallScreen();
    const sync = () => world?.setActive(inView && !document.hidden);
    const io = new IntersectionObserver(([e]) => {
      inView = e.isIntersecting;
      if (inView) world?.play();
      sync();
    }, { threshold: 0.25 });
    const ro = new ResizeObserver(() => { world?.setWideLayout(el.clientWidth >= 900); world?.resize(); });
    import("./south-scene").then(({ createSouthMap }) => {
      if (!alive) return;
      try {
        world = createSouthMap(canvas, {
          kinds: stableKinds, home, labels: labels.current, isles: { hs: hsEl.current, ts: tsEl.current },
          reduce, mobile: small, maxDpr: small ? 1.5 : 2,
          getCb: () => ({ pick: (n) => cb.current.pick(n), hover: (n) => cb.current.hover(n) }),
          onAzimuth: (a) => { el.style.setProperty("--az", `${(-a * 180) / Math.PI}deg`); },
          onLost: () => cb.current.fail(),
        });
        api.current = world;
        world.setWideLayout(el.clientWidth >= 900);
        world.resize();
        setReady(true);
        io.observe(el); ro.observe(el);
        document.addEventListener("visibilitychange", sync);
      } catch { cb.current.fail(); }
    }).catch(() => cb.current.fail());
    return () => {
      alive = false; io.disconnect(); ro.disconnect();
      document.removeEventListener("visibilitychange", sync);
      world?.dispose(); api.current = null;
    };
  }, [stableKinds, home]);

  useEffect(() => { api.current?.setFilter(filter); }, [filter, ready]);
  useEffect(() => { api.current?.setSelected(selected); }, [selected, ready]);
  useEffect(() => { api.current?.setHover(hover); }, [hover]);

  useEffect(() => {
    const reset = () => { setTop(false); api.current?.resetView(); };
    window.addEventListener("gt-reset", reset);
    return () => window.removeEventListener("gt-reset", reset);
  }, []);

  const dim = (n: string) => (filter === "bk" ? kinds[n] === "ip" : filter === "ip" ? kinds[n] === "bk" : false);
  const toggleTop = () => { const v = !top; setTop(v); api.current?.setTopDown(v); };

  return (
    <div ref={stage} className="gt-atlas__stage" data-ready={ready || undefined}>
      <canvas ref={cv} className="gt-atlas__cv" aria-hidden />
      {!ready && <p className="gt-atlas__load" role="status"><i aria-hidden />Đang tải bản đồ…</p>}
      <div className="gt-atlas__labels">
        {names.map((n) => (
          <button
            key={n} type="button" ref={(e) => { labels.current[n] = e; }}
            className="gt-lbl" data-kind={kinds[n]} data-home={n === home || undefined} data-dim={dim(n) || undefined} data-hover={hover === n || undefined}
            aria-pressed={selected === n}
            onClick={() => onPick(n)} onMouseEnter={() => setHover(n)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(n)} onBlur={() => setHover(null)}
          >
            {n === home && <i aria-hidden>★</i>}{n}
          </button>
        ))}
        <button type="button" ref={hsEl} className="gt-lbl gt-lbl--isle" data-kind={kinds["Đà Nẵng"]} data-dim={dim("Đà Nẵng") || undefined} onClick={() => onPick("Đà Nẵng")}>
          <small>Quần đảo</small>Hoàng Sa<em>Đà Nẵng</em>
        </button>
        <button type="button" ref={tsEl} className="gt-lbl gt-lbl--isle" data-kind={kinds["Khánh Hòa"]} data-dim={dim("Khánh Hòa") || undefined} onClick={() => onPick("Khánh Hòa")}>
          <small>Quần đảo</small>Trường Sa<em>Khánh Hòa</em>
        </button>
      </div>

      <div className="gt-atlas__hud" aria-hidden={false}>
        <span className="gt-atlas__compass" aria-hidden><i /><b>B</b></span>
        <div className="gt-atlas__ctl">
          <button type="button" aria-pressed={top} onClick={toggleTop}>{top ? "Góc nghiêng 3D" : "Nhìn từ trên"}</button>
          <button type="button" onClick={() => { setTop(false); api.current?.resetView(); }}>Đặt lại</button>
        </div>
      </div>
      <p className="gt-atlas__drag" aria-hidden><span />Kéo để xoay · chạm tỉnh để xem</p>
    </div>
  );
}