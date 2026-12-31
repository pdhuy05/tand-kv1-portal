"use client";

import { useEffect, useRef, useState } from "react";
import { chapterNo } from "@/app/gioi-thieu/_core/chapters";
import { ui } from "@/app/gioi-thieu/_core/store";
import { IconBuilding, IconGlobe, IconMail, IconUserCheck } from "@/app/gioi-thieu/_ui/Icons";
import { type Svg } from "./doc-icons";
import DocCards from "./DocCards";
import Notes from "./Notes";
import { parseNote, splitDoc, type Note } from "./parse";
import Reception from "./Reception";
import Ticket from "./Ticket";
import WayPicker from "./WayPicker";
import "./filing.css";

type Filing = { ways: readonly string[]; docs: readonly string[]; notes: readonly string[] };
type Contact = { addr: string; phone: string; note: string };

/* Tên ngắn + biểu tượng của bốn hình thức, theo đúng thứ tự trong filing.ways (cũng là thứ tự vật thể trong cảnh 3D). Câu đầy đủ vẫn lấy từ config. */
const WAYS: readonly { label: string; Icon: Svg }[] = [
  { label: "Trực tiếp", Icon: IconBuilding },
  { label: "Bưu điện", Icon: IconMail },
  { label: "Ủy quyền", Icon: IconUserCheck },
  { label: "Trực tuyến", Icon: IconGlobe },
];
const wayOf = (i: number) => WAYS[i] ?? { label: `Cách ${i + 1}`, Icon: IconBuilding };

/**
 * Chương 07 · sân khấu cuối — "Hồ sơ được khâu từng bước".
 * Một sợi chỉ vàng chạy dọc trang: các mũi khâu (nét đứt) được may liền lại theo vị trí cuộn, kim dừng ở chỗ bạn đang đọc.
 * Mở đầu bằng "vé tiếp nhận" (Reception.tsx), rồi bốn chặng theo đúng thứ tự làm việc: chọn hình thức (WayPicker.tsx) → chuẩn bị giấy tờ (DocCards.tsx) →
 * kiểm tra lưu ý (Notes.tsx) → nhận phiếu tự kiểm tra (Ticket.tsx; đóng dấu khi đủ giấy tờ). Trạng thái chung (done, way) nằm ở đây.
 * Cảnh 3D bên phải là bộ hồ sơ: mỗi giấy tờ được đánh dấu (ui.done) thì một tờ giấy bay vào bìa, đủ giấy tờ thì bìa đóng lại và đóng dấu. Mọi chữ luôn hiển thị sẵn.
 * Ô đánh dấu chỉ nằm trên trình duyệt người dùng; phiếu chỉ để tự kiểm tra, không phải xác nhận của Tòa án.
 */
export default function FilingGuide({ filing, contact }: { filing: Filing; contact: Contact }) {
  const [done, setDone] = useState<Record<number, boolean>>({});
  const [way, setWay] = useState(0);
  const root = useRef<HTMLDivElement>(null);

  const phones = contact.phone.split(" · ").filter((p) => /^\d+$/.test(p));
  const hours = contact.note.replace(/^Giờ làm việc:\s*/i, "");
  const W = wayOf(way);
  const docItems = filing.docs.map(splitDoc);
  const notes = filing.notes.map(parseNote);
  const copies = notes.filter((n): n is Extract<Note, { kind: "copy" }> => n.kind === "copy");
  const others = notes.filter((n) => n.kind !== "copy");

  /* Cảnh 3D cuối trang đọc danh sách này: giấy tờ nào được đánh dấu thì tờ giấy tương ứng bay vào bìa hồ sơ. */
  useEffect(() => { ui.done = filing.docs.map((_, i) => !!done[i]); }, [done, filing.docs]);
  useEffect(() => { ui.docs = filing.docs.map((t) => splitDoc(t).title); }, [filing.docs]);
  useEffect(() => () => { ui.done = []; ui.docs = []; }, []);
  useEffect(() => {
    const reset = () => setDone({});
    window.addEventListener("gt-reset", reset);
    return () => window.removeEventListener("gt-reset", reset);
  }, []);

  /* Sợi chỉ: --head (px) = đoạn đã khâu tính từ đầu chuỗi chặng; mỗi nút chặng sáng lên khi kim đi qua. Cuộn xuống hay lên đều đúng. */
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const nodes = Array.from(el.querySelectorAll<HTMLElement>("[data-node]"));
    let raf = 0;
    const calc = () => {
      raf = 0;
      const mid = window.innerHeight * 0.6;
      const r = el.getBoundingClientRect();
      el.style.setProperty("--head", `${Math.min(Math.max(mid - r.top, 0), r.height)}px`);
      for (const n of nodes) {
        const b = n.getBoundingClientRect();
        const v = b.top + b.height / 2 <= mid ? "true" : "false";
        if (n.getAttribute("data-reached") !== v) n.setAttribute("data-reached", v);
      }
    };
    const tick = () => { if (!raf) raf = requestAnimationFrame(calc); };
    calc();
    window.addEventListener("scroll", tick, { passive: true });
    window.addEventListener("resize", tick);
    return () => { window.removeEventListener("scroll", tick); window.removeEventListener("resize", tick); if (raf) cancelAnimationFrame(raf); };
  }, []);

  return (
    <div className="gt-fj" ref={root}>
      {/* Điểm xuất phát: "vé tiếp nhận" */}
      <Reception addr={contact.addr} phones={phones} hours={hours} />

      <div className="gt-fj__path">
        <span className="gt-fj__needle" aria-hidden />

        {/* 1 — Hình thức nộp */}
        <section className="gt-fj__st" data-reveal="up">
          <span className="gt-fj__node" data-node aria-hidden>1</span>
          <div className="gt-fj__body">
            <header className="gt-fj__hd">
              <h3>Chọn hình thức nộp</h3>
              <p>Chọn cách bạn định nộp. Lựa chọn hiện trên phiếu ở bước 4.</p>
            </header>
            <WayPicker ways={filing.ways} labels={WAYS.map((w) => w.label)} way={way} onPick={setWay} />
            {way === 0 && <p className="gt-fj__hint">Chưa rõ vụ việc thuộc cơ sở nào? Xem <a href="#dia-ban">địa bàn phụ trách</a> trước khi đến nộp.</p>}
          </div>
        </section>

        {/* 2 — Giấy tờ */}
        <section className="gt-fj__st" data-reveal="up">
          <span className="gt-fj__node" data-node aria-hidden>2</span>
          <div className="gt-fj__body">
            <header className="gt-fj__hd"><h3>Chuẩn bị giấy tờ</h3></header>
            <DocCards docs={docItems} done={done} onToggle={(i, on) => setDone((s) => ({ ...s, [i]: on }))} onClear={() => setDone({})} />
          </div>
        </section>

        {/* 3 — Lưu ý */}
        <section className="gt-fj__st" data-reveal="up">
          <span className="gt-fj__node" data-node aria-hidden>3</span>
          <div className="gt-fj__body">
            <header className="gt-fj__hd">
              <h3>Ghi đúng, tránh nhầm</h3>
              <p>Những điều cần kiểm tra trước khi nộp.</p>
            </header>
            <Notes copies={copies} others={others} />
          </div>
        </section>

        {/* 4 — Phiếu tự kiểm tra: tài liệu số hóa (Ticket.tsx), đánh dấu đồng bộ với chặng 2 */}
        <section className="gt-fj__st" data-reveal="up">
          <span className="gt-fj__node" data-node aria-hidden>4</span>
          <div className="gt-fj__body">
            <Ticket
              no={chapterNo("ho-so")}
              way={W}
              docs={docItems.map((d) => d.title)}
              done={done}
              address={contact.addr}
              onToggle={(i, on) => setDone((s) => ({ ...s, [i]: on }))}
              onReset={() => setDone({})}
            />
          </div>
        </section>
      </div>
    </div>
  );
}