"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { SOUTH, COURT } from "@/app/gioi-thieu/_core/south-data";
import SouthMap, { canMap3D, type Kind } from "./SouthMap";

type Row = readonly [string, string];

/** Thẩm quyền: bốn nhóm, mỗi lần mở một nhóm (mọi nội dung đều nằm sẵn trong trang, chỉ ẩn bằng thuộc tính hidden). */
export function PowerTabs({ items }: { items: readonly Row[] }) {
  const [sel, setSel] = useState(0);
  const uid = useId();
  const n = items.length;
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowRight") { e.preventDefault(); setSel((sel + 1) % n); }
    if (e.key === "ArrowUp" || e.key === "ArrowLeft") { e.preventDefault(); setSel((sel + n - 1) % n); }
  };
  return (
    <div className="gt-pw">
      <div className="gt-pw__tabs" role="tablist" aria-label="Nhóm thẩm quyền" onKeyDown={key}>
        {items.map(([t], i) => (
          <button key={t} role="tab" id={`${uid}-t${i}`} aria-controls={`${uid}-p${i}`} aria-selected={sel === i} tabIndex={sel === i ? 0 : -1} onClick={() => setSel(i)}>
            <b>{String(i + 1).padStart(2, "0")}</b><span>{t}</span>
          </button>
        ))}
      </div>
      <div className="gt-pw__stage">
        {items.map(([t, x], i) => (
          <article key={t} role="tabpanel" id={`${uid}-p${i}`} aria-labelledby={`${uid}-t${i}`} hidden={sel !== i} className="gt-pw__panel">
            <span className="gt-pw__ghost" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
            <p className="gt-pw__no">Thẩm quyền · {String(i + 1).padStart(2, "0")} / {String(n).padStart(2, "0")}</p>
            <h3>{t}</h3>
            <p className="gt-pw__text">{x}</p>
          </article>
        ))}
      </div>
    </div>
  );
}

type Filter = "all" | "bk" | "ip";
type View = "map" | "list";

/** Khoảng cách đường chim bay (km) giữa hai điểm kinh độ, vĩ độ */
const km = (a: readonly [number, number], b: readonly [number, number]) => {
  const r = Math.PI / 180, R = 6371;
  const dLa = (b[1] - a[1]) * r, dLo = (b[0] - a[0]) * r;
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(a[1] * r) * Math.cos(b[1] * r) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

/**
 * Thẩm quyền đặc biệt: BẢN ĐỒ 3D phía Nam (Đà Nẵng → Cà Mau) là sân khấu chính; có thể đổi sang DANH SÁCH.
 * Bấm ô số lớn để lọc (Tất cả / Phá sản / Sở hữu trí tuệ); chạm một tỉnh trên bản đồ hoặc trong danh sách để xem chi tiết.
 * Không có WebGL thì chỉ còn danh sách (đủ nội dung). Esc hoặc "Đóng" bỏ chọn.
 * Sự kiện "gt-reset" (chế độ quầy, xem ChapterNav) đưa mọi lựa chọn về ban đầu.
 */
export function SpecialLists({ bankruptcy, ip, home = "TP. Hồ Chí Minh" }: { bankruptcy: readonly string[]; ip: readonly string[]; home?: string }) {
  const [sel, setSel] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [view, setView] = useState<View>("list");
  const [can3d, setCan3d] = useState(false);
  const [failed, setFailed] = useState(false); // bản đồ 3D đã thử nhưng lỗi giữa chừng → báo rõ cho người dùng
  const uid = useId();
  const detailId = `${uid}-detail`;
  const gridId = `${uid}-grid`;

  useEffect(() => {
    if (canMap3D()) { setCan3d(true); setView("map"); }
    const reset = () => { setSel(null); setFilter("all"); };
    window.addEventListener("gt-reset", reset);
    return () => window.removeEventListener("gt-reset", reset);
  }, []);

  const inBk = (w: string) => bankruptcy.includes(w);
  const inIp = (w: string) => ip.includes(w);
  const both = ip.filter(inBk);
  const ipOnly = ip.filter((w) => !inBk(w));
  const bkOnly = bankruptcy.filter((w) => !inIp(w));
  const all = [...both, ...ipOnly, ...bkOnly];
  const total = all.length;
  const known = useMemo(() => new Set(SOUTH.provinces.map((p) => p.name)), []);
  const onMap = all.filter((w) => known.has(w)); // tỉnh chưa có hình trên bản đồ vẫn có trong danh sách, không để nhãn "mồ côi"
  const kindOf = (w: string): Kind => (inBk(w) && inIp(w) ? "both" : inIp(w) ? "ip" : "bk");
  const kinds = useMemo(() => Object.fromEntries(all.map((w) => [w, kindOf(w)])) as Record<string, Kind>, [bankruptcy, ip]); // eslint-disable-line react-hooks/exhaustive-deps

  const tabs: { id: Filter; label: string; n: number }[] = [
    { id: "all", label: "Tất cả", n: total },
    { id: "bk", label: "Phá sản", n: bankruptcy.length },
    { id: "ip", label: "Sở hữu trí tuệ", n: ip.length },
  ];
  const caption =
    filter === "bk" ? `Phá sản: ${bankruptcy.length} tỉnh, thành thuộc thẩm quyền của Tòa án này.`
    : filter === "ip" ? `Sở hữu trí tuệ, chuyển giao công nghệ: ${ip.length} tỉnh, thành thuộc thẩm quyền của Tòa án này.`
    : `${total} tỉnh, thành có thẩm quyền đặc biệt; ${both.length} tỉnh, thành thuộc cả hai lĩnh vực.`;

  const groups = [
    { key: "both", title: "Cả hai lĩnh vực", list: both },
    { key: "ip", title: "Chỉ Sở hữu trí tuệ, chuyển giao công nghệ", list: ipOnly },
    { key: "bk", title: "Chỉ Phá sản", list: bkOnly },
  ].filter((g) => g.list.length > 0);

  const dimmed = (w: string) => (filter === "bk" ? !inBk(w) : filter === "ip" ? !inIp(w) : false);
  const kindLabel: Record<Kind, string> = { both: "Cả hai lĩnh vực", ip: "Sở hữu trí tuệ", bk: "Phá sản" };

  const onTabKey = (e: React.KeyboardEvent) => {
    const i = tabs.findIndex((t) => t.id === filter);
    if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); setFilter(tabs[(i + 1) % tabs.length].id); }
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); setFilter(tabs[(i + tabs.length - 1) % tabs.length].id); }
  };

  const selBk = sel ? inBk(sel) : false;
  const selIp = sel ? inIp(sel) : false;
  const verdict = selBk && selIp ? "Có thẩm quyền ở cả hai lĩnh vực." : selBk ? "Chỉ thuộc lĩnh vực Phá sản." : "Chỉ thuộc lĩnh vực Sở hữu trí tuệ, chuyển giao công nghệ.";
  const rows = [
    { label: "Phá sản", yes: selBk },
    { label: "Sở hữu trí tuệ, chuyển giao công nghệ", yes: selIp },
  ];
  const toggle = (w: string | null) => setSel(w === null || sel === w ? null : w);
  const dist = sel && sel !== home ? Math.round(km(COURT, SOUTH.provinces.find((p) => p.name === sel)?.c ?? COURT) / 10) * 10 : null;
  const mapOn = can3d && view === "map";
  const count = filter === "bk" ? bankruptcy.length : filter === "ip" ? ip.length : total;

  const detail = (
    <section id={detailId} className="gt-sp__detail" data-open={sel ? "true" : "false"} aria-live="polite" aria-label="Chi tiết tỉnh, thành đang chọn">
      {sel ? (
        <>
          <header className="gt-sp__dhead">
            <div>
              <p className="gt-sp__dkicker">{sel === home ? "Địa bàn của Tòa án" : "Tỉnh, thành đang chọn"}</p>
              <h3 className="gt-sp__dname">{sel}</h3>
            </div>
            <button type="button" className="gt-sp__close" onClick={() => setSel(null)} aria-label="Đóng chi tiết">
              <span aria-hidden>×</span> Đóng
            </button>
          </header>
          <ul className="gt-sp__dgrid">
            {rows.map((r) => (
              <li key={r.label} data-yes={r.yes ? "true" : "false"}>
                <span className="gt-sp__mark" aria-hidden>{r.yes ? "✓" : "–"}</span>
                <div>
                  <p className="gt-sp__dlabel">{r.label}</p>
                  <p className="gt-sp__dstate">{r.yes ? "Thuộc phạm vi thẩm quyền" : "Không thuộc phạm vi thẩm quyền"}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="gt-sp__dverdict">{verdict}</p>
          {dist !== null && <p className="gt-sp__dist"><b>≈ {dist} km</b> từ trụ sở Tòa án (đường chim bay, tính đến tâm tỉnh)</p>}
        </>
      ) : (
        <p className="gt-sp__hint">
          <span className="gt-sp__tap" aria-hidden>●</span>
          {mapOn ? "Chạm vào một tỉnh trên bản đồ để xem tỉnh đó thuộc phạm vi thẩm quyền nào." : "Chạm vào tên một tỉnh, thành để xem tỉnh đó thuộc phạm vi thẩm quyền nào."}
        </p>
      )}
    </section>
  );

  return (
    <div className="gt-sp__cols" data-view={mapOn ? "map" : "list"} onKeyDown={(e) => { if (e.key === "Escape") setSel(null); }}>
      <div data-reveal="up" className="gt-sp__filter">
        <div className="gt-sp__tabs" role="tablist" aria-label="Lọc theo lĩnh vực" onKeyDown={onTabKey}>
          {tabs.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={filter === t.id} aria-controls={gridId} tabIndex={filter === t.id ? 0 : -1} onClick={() => setFilter(t.id)}>
              <b><span data-count={t.n}>{t.n}</span></b>
              <span>{t.label}</span>
            </button>
          ))}
        </div>
        <div className="gt-sp__capbar">
          <p className="gt-sp__cap" aria-live="polite">{caption}</p>
          {can3d && (
            <div className="gt-sp__view" role="group" aria-label="Kiểu hiển thị">
              <button type="button" aria-pressed={view === "map"} onClick={() => setView("map")}>Bản đồ 3D</button>
              <button type="button" aria-pressed={view === "list"} onClick={() => setView("list")}>Danh sách</button>
            </div>
          )}
        </div>
      </div>

      {mapOn && (
        <div id={gridId} role="tabpanel" className="gt-atlas" data-reveal="up">
          <SouthMap names={onMap} kinds={kinds} home={home} filter={filter} selected={sel} onPick={toggle} onFail={() => { setCan3d(false); setFailed(true); setView("list"); }} />
          <aside className="gt-atlas__panel" data-sel={sel ? "" : undefined} aria-label="Chú giải và chi tiết">
            <div className="gt-atlas__reach">
              <p className="gt-atlas__kick">Phạm vi thẩm quyền</p>
              <p className="gt-atlas__big"><b>{String(count).padStart(2, "0")}</b><span>tỉnh, thành</span></p>
              <p className="gt-atlas__range">Từ Đà Nẵng đến Cà Mau, tâm tại số 4-6 Lý Tự Trọng, TP. Hồ Chí Minh.</p>
            </div>
            <ul className="gt-atlas__legend">
              {(["both", "ip", "bk"] as const).filter((k) => all.some((w) => kindOf(w) === k)).map((k) => (
                <li key={k} data-kind={k}><i aria-hidden />{kindLabel[k]}</li>
              ))}
              <li data-kind="home"><i aria-hidden>★</i>Địa bàn của Tòa án, tâm các cung sáng</li>
            </ul>
            {detail}
          </aside>
          <p className="gt-atlas__foot">Bản đồ minh họa theo ranh giới đơn vị hành chính mới sau 01/7/2025, không dùng để xác định địa giới. Vị trí hai quần đảo được thu gần về phía biển để vừa khung.</p>
        </div>
      )}

      {failed && !mapOn && <p className="gt-sp__notice" role="status">Không thể hiển thị bản đồ 3D trên thiết bị này. Danh sách đầy đủ các tỉnh, thành được hiển thị bên dưới.</p>}

      {!mapOn && (
        <div id={gridId} role="tabpanel" className="gt-sp__groups">
          {groups.map((g, gi) => (
            <div key={g.key} className="gt-sp__group" data-reveal="up" style={{ "--d": `${gi * 120}ms` } as React.CSSProperties}>
              <h4 className="gt-sp__gh"><span>{g.title}</span><em>{g.list.length} tỉnh, thành</em></h4>
              <ul className="gt-sp__grid">
                {g.list.map((w) => (
                  <li key={w}>
                    <button
                      type="button"
                      className="gt-sp__tile"
                      data-home={w === home ? "true" : undefined}
                      data-dim={dimmed(w) ? "true" : undefined}
                      aria-pressed={sel === w}
                      aria-controls={detailId}
                      onClick={() => toggle(w)}
                    >
                      <span className="gt-sp__tname">{w}</span>
                      {w === home && <span className="gt-sp__home">★ Địa bàn của Tòa</span>}
                      <span className="gt-sp__pills" aria-hidden>
                        <i data-on={inBk(w) ? "true" : "false"}>Phá sản</i>
                        <i data-on={inIp(w) ? "true" : "false"}>Sở hữu trí tuệ</i>
                      </span>
                      <span className="sr-only">{`${inBk(w) ? "Thuộc" : "Không thuộc"} Phá sản; ${inIp(w) ? "thuộc" : "không thuộc"} Sở hữu trí tuệ.`}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {!mapOn && detail}
    </div>
  );
}