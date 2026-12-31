"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Ô chọn ngày dùng chung cho toàn website.
 *  - Gõ trực tiếp theo thứ tự NGÀY / THÁNG / NĂM (dd/mm/yyyy), tự chèn dấu "/".
 *  - Bấm vào ô hoặc biểu tượng lịch để mở lịch; tuần bắt đầu từ Thứ 2.
 *  - value / onChange dùng chuỗi "yyyy-mm-dd" (giống <input type="date"> cũ) nên chỗ gọi không phải đổi logic.
 *  - min / max chỉ làm mờ các ngày không chọn được trên lịch; ngày gõ tay vẫn được nhận để nơi gọi tự báo lỗi.
 */

type Props = {
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  id?: string;
  /** class cho ô nhập (nơi gọi tự quyết định kiểu viền, chiều cao, phông) */
  className?: string;
  /** class cho khung bọc ngoài (thường chỉ cần margin) */
  wrapperClassName?: string;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  allowClear?: boolean;
  "aria-invalid"?: boolean;
  "aria-label"?: string;
};

/* ---------- Xử lý ngày (chỉ dùng chuỗi, không phụ thuộc múi giờ) ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
const toISO = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const todayISO = () => {
  const n = new Date();
  return toISO(n.getFullYear(), n.getMonth() + 1, n.getDate());
};
const daysIn = (y: number, m0: number) => new Date(y, m0 + 1, 0).getDate();

function parseISO(s: string): { y: number; m: number; d: number } | null {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!r) return null;
  const y = +r[1], m = +r[2], d = +r[3];
  if (m < 1 || m > 12 || d < 1 || d > daysIn(y, m - 1)) return null;
  return { y, m, d };
}
const formatVN = (iso: string) => {
  const p = parseISO(iso);
  return p ? `${pad(p.d)}/${pad(p.m)}/${p.y}` : "";
};
function parseVN(s: string): string | null {
  const r = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s);
  if (!r) return null;
  const iso = toISO(+r[3], +r[2], +r[1]);
  return parseISO(iso) && +r[3] >= 1000 ? iso : null;
}

/**
 * Chuẩn hóa chữ người dùng gõ thành "dd/mm/yyyy".
 * Gõ "3/5/2026" hay "03052026" đều ra 03/05/2026. Khi đang xóa thì không tự chèn lại dấu "/".
 */
function maskInput(raw: string, autoSlash: boolean): string {
  let d = "", m = "", y = "", stage = 0;
  for (const ch of raw) {
    if (/\d/.test(ch)) {
      if (stage === 0) { d += ch; if (d.length === 2) stage = 1; }
      else if (stage === 1) { m += ch; if (m.length === 2) stage = 2; }
      else if (y.length < 4) y += ch;
    } else if (stage === 0 && d.length === 1) { d = "0" + d; stage = 1; }
    else if (stage === 1 && m.length === 1) { m = "0" + m; stage = 2; }
  }
  let s = d;
  if (m || y || (autoSlash && d.length === 2)) s += "/" + m;
  if (y || (autoSlash && m.length === 2)) s += "/" + y;
  return s;
}

// Tránh cảnh báo useLayoutEffect khi render phía server
const useIsoLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const MONTHS = Array.from({ length: 12 }, (_, i) => `Tháng ${i + 1}`);
const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

function IconCalendar(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} aria-hidden {...p}>
      <rect x="3" y="4.5" width="14" height="12.5" />
      <path d="M3 8.5h14M7 2.5v4M13 2.5v4" strokeLinecap="square" />
    </svg>
  );
}
function IconChevron({ dir, ...p }: { dir: "left" | "right" } & React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden {...p}>
      <path d={dir === "left" ? "M12 5l-5 5 5 5" : "M8 5l5 5-5 5"} strokeLinecap="square" />
    </svg>
  );
}

const navBtn = "flex h-9 w-9 items-center justify-center border border-ink transition-colors hover:bg-ink hover:text-paper";
const footBtn =
  "min-h-[36px] px-2 font-mono text-xs uppercase tracking-widest underline-offset-4 decoration-2 decoration-accent transition-colors hover:text-accent hover:underline disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:no-underline";

export default function DatePicker({
  value,
  onChange,
  min,
  max,
  id,
  className = "",
  wrapperClassName = "",
  placeholder = "dd/mm/yyyy",
  required,
  disabled,
  allowClear = true,
  "aria-invalid": ariaInvalid,
  "aria-label": ariaLabel,
}: Props) {
  const committed = value ? formatVN(value) : "";
  const [draft, setDraft] = useState(committed);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"days" | "months" | "years">("days");
  const [cursor, setCursor] = useState({ y: 2000, m: 0 }); // tháng đang hiển thị (m: 0-11)
  const [yearStart, setYearStart] = useState(2000);
  const [focusDate, setFocusDate] = useState(""); // ngày đang giữ tiêu điểm bàn phím trong lưới
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const focusGridRef = useRef(false);

  // Giá trị từ bên ngoài đổi (chọn lịch, reset form...) thì ô chữ cập nhật theo
  useEffect(() => {
    setDraft(value ? formatVN(value) : "");
  }, [value]);

  // Chữ đang gõ dở/không hợp lệ: chặn gửi form và báo trên ô
  const pending = draft !== committed;
  useEffect(() => {
    inputRef.current?.setCustomValidity(pending ? "Nhập ngày theo dạng dd/mm/yyyy, ví dụ 05/03/2026." : "");
  }, [pending]);

  const isDisabled = useCallback((iso: string) => Boolean((min && iso < min) || (max && iso > max)), [min, max]);

  /* ---------- Mở / đóng ---------- */
  function openCal(toGrid: boolean) {
    if (disabled) return;
    const base = parseISO(value) ? value : todayISO();
    const p = parseISO(base)!;
    setCursor({ y: p.y, m: p.m - 1 });
    setFocusDate(base);
    setView("days");
    focusGridRef.current = toGrid;
    setOpen(true);
  }
  function closeCal(returnFocus = false) {
    setOpen(false);
    focusGridRef.current = false;
    if (returnFocus) inputRef.current?.focus();
  }
  const revertDraft = () => setDraft(committed);

  // Bấm ra ngoài thì đóng
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      const t = e.target as Node;
      if (wrapRef.current?.contains(t) || popRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  // Đặt vị trí lịch (cố định theo màn hình, tự lật lên trên nếu bên dưới hết chỗ)
  const place = useCallback(() => {
    const a = wrapRef.current;
    if (!a) return;
    const r = a.getBoundingClientRect();
    const w = popRef.current?.offsetWidth ?? 296;
    const h = popRef.current?.offsetHeight ?? 340;
    const left = Math.min(Math.max(8, r.left), window.innerWidth - w - 8);
    const below = window.innerHeight - r.bottom;
    const up = below < h + 8 && r.top > below;
    const top = up ? Math.max(8, r.top - h - 4) : r.bottom + 4;
    setPos({ top, left });
  }, []);
  useIsoLayoutEffect(() => {
    if (open) place();
    else setPos(null);
  }, [open, place]);
  useEffect(() => {
    if (!open) return;
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place]);

  // Chuyển tiêu điểm vào đúng ô ngày khi dùng bàn phím
  useEffect(() => {
    if (open && view === "days" && focusGridRef.current) {
      popRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focusDate}"]`)?.focus();
    }
  }, [open, view, focusDate, cursor]);

  /* ---------- Gõ tay ---------- */
  function onType(raw: string) {
    const next = maskInput(raw, raw.length > draft.length);
    setDraft(next);
    if (next === "") {
      if (value) onChange("");
      return;
    }
    const iso = parseVN(next);
    if (iso) {
      if (iso !== value) onChange(iso);
      const p = parseISO(iso)!;
      setCursor({ y: p.y, m: p.m - 1 });
      setFocusDate(iso);
    }
  }

  function onPaste(e: React.ClipboardEvent<HTMLInputElement>) {
    const t = e.clipboardData.getData("text").trim();
    const r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t); // dán dạng yyyy-mm-dd
    if (r) {
      e.preventDefault();
      onType(`${pad(+r[3])}/${pad(+r[2])}/${r[1]}`);
    }
  }

  /* ---------- Chọn ngày ---------- */
  function pick(iso: string) {
    if (isDisabled(iso)) return;
    onChange(iso);
    setDraft(formatVN(iso));
    closeCal(true);
  }

  /* ---------- Điều hướng trên lịch ---------- */
  function shiftMonth(delta: number) {
    const total = cursor.y * 12 + cursor.m + delta;
    const y = Math.floor(total / 12), m = total - y * 12;
    setCursor({ y, m });
    const p = parseISO(focusDate);
    setFocusDate(toISO(y, m + 1, Math.min(p?.d ?? 1, daysIn(y, m))));
  }
  function onHeaderPrev() {
    if (view === "days") shiftMonth(-1);
    else if (view === "months") setCursor((c) => ({ ...c, y: c.y - 1 }));
    else setYearStart((y) => y - 12);
  }
  function onHeaderNext() {
    if (view === "days") shiftMonth(1);
    else if (view === "months") setCursor((c) => ({ ...c, y: c.y + 1 }));
    else setYearStart((y) => y + 12);
  }
  function onTitleClick() {
    if (view === "days") setView("months");
    else if (view === "months") {
      setYearStart(cursor.y - 4);
      setView("years");
    } else setView("days");
  }

  function onGridKey(e: React.KeyboardEvent) {
    const p = parseISO(focusDate);
    if (!p) return;
    const d = new Date(p.y, p.m - 1, p.d);
    const monthJump = (n: number) => {
      const total = p.y * 12 + (p.m - 1) + n;
      const y = Math.floor(total / 12), m = total - y * 12;
      return new Date(y, m, Math.min(p.d, daysIn(y, m)));
    };
    let next: Date | null = null;
    switch (e.key) {
      case "ArrowLeft": next = new Date(p.y, p.m - 1, p.d - 1); break;
      case "ArrowRight": next = new Date(p.y, p.m - 1, p.d + 1); break;
      case "ArrowUp": next = new Date(p.y, p.m - 1, p.d - 7); break;
      case "ArrowDown": next = new Date(p.y, p.m - 1, p.d + 7); break;
      case "Home": next = new Date(p.y, p.m - 1, p.d - ((d.getDay() + 6) % 7)); break;
      case "End": next = new Date(p.y, p.m - 1, p.d + (6 - ((d.getDay() + 6) % 7))); break;
      case "PageUp": next = e.shiftKey ? monthJump(-12) : monthJump(-1); break;
      case "PageDown": next = e.shiftKey ? monthJump(12) : monthJump(1); break;
      default: return;
    }
    e.preventDefault();
    setFocusDate(toISO(next.getFullYear(), next.getMonth() + 1, next.getDate()));
    setCursor({ y: next.getFullYear(), m: next.getMonth() });
  }

  function onPopKey(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      closeCal(true);
    } else if (e.key === "Tab") {
      // Lịch nằm ngoài luồng Tab: đóng lại và trả tiêu điểm về ô để Tab đi tiếp đúng thứ tự
      closeCal(true);
    }
  }

  /* ---------- Dựng lưới ngày ---------- */
  const today = todayISO();
  const first = new Date(cursor.y, cursor.m, 1);
  const offset = (first.getDay() + 6) % 7; // Thứ 2 là cột đầu
  const cells = Array.from({ length: 42 }, (_, i) => {
    const dt = new Date(cursor.y, cursor.m, 1 - offset + i);
    return { iso: toISO(dt.getFullYear(), dt.getMonth() + 1, dt.getDate()), day: dt.getDate(), inMonth: dt.getMonth() === cursor.m };
  });
  const selected = parseISO(value) ? value : "";

  const title = view === "days" ? `Tháng ${cursor.m + 1}, ${cursor.y}` : view === "months" ? String(cursor.y) : `${yearStart} – ${yearStart + 11}`;
  const invalid = ariaInvalid || (pending && draft.length === 10);

  const popover = open && (
    <div
      ref={popRef}
      role="dialog"
      aria-label="Chọn ngày"
      onMouseDown={(e) => e.preventDefault()} // giữ tiêu điểm ở ô nhập khi bấm trong lịch
      onKeyDown={onPopKey}
      style={{ top: pos?.top ?? 0, left: pos?.left ?? 0, visibility: pos ? "visible" : "hidden" }}
      className="fixed z-[100] w-[296px] max-w-[calc(100vw-16px)] border border-ink bg-paper p-2 text-ink shadow-[4px_4px_0_0_var(--ink)]"
    >
      <div className="flex items-center gap-2">
        <button type="button" onClick={onHeaderPrev} className={navBtn} aria-label={view === "days" ? "Tháng trước" : view === "months" ? "Năm trước" : "12 năm trước"}>
          <IconChevron dir="left" className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onTitleClick}
          className="min-h-9 flex-1 px-2 text-center font-serif text-base font-black transition-colors hover:text-accent"
          aria-label="Đổi cách xem: ngày, tháng, năm"
        >
          {title}
        </button>
        <button type="button" onClick={onHeaderNext} className={navBtn} aria-label={view === "days" ? "Tháng sau" : view === "months" ? "Năm sau" : "12 năm sau"}>
          <IconChevron dir="right" className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2 h-[268px]">
        {view === "days" && (
          <div role="grid" aria-label={`Tháng ${cursor.m + 1} năm ${cursor.y}`} onKeyDown={onGridKey}>
            <div className="grid grid-cols-7 border-b border-ink" role="row">
              {WEEKDAYS.map((w) => (
                <span key={w} role="columnheader" className={`flex h-7 items-center justify-center font-mono text-[10px] uppercase tracking-widest ${w === "CN" ? "text-accent" : ""}`}>
                  {w}
                </span>
              ))}
            </div>
            <div className="grid grid-cols-7">
              {cells.map((c) => {
                const isSel = c.iso === selected;
                const off = isDisabled(c.iso);
                return (
                  <button
                    key={c.iso}
                    type="button"
                    role="gridcell"
                    data-date={c.iso}
                    tabIndex={c.iso === focusDate ? 0 : -1}
                    aria-selected={isSel}
                    aria-disabled={off || undefined}
                    aria-current={c.iso === today ? "date" : undefined}
                    aria-label={formatVN(c.iso)}
                    onClick={() => pick(c.iso)}
                    className={`flex h-10 items-center justify-center font-mono text-sm transition-colors focus-visible:outline-offset-[-2px] ${
                      isSel ? "bg-ink text-paper" : off ? "cursor-not-allowed line-through opacity-30" : "hover:bg-[var(--page)]"
                    } ${!c.inMonth && !isSel ? "text-[var(--muted)]/60" : ""} ${c.iso === today && !isSel ? "font-black underline decoration-accent decoration-2 underline-offset-4" : ""}`}
                  >
                    {c.day}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {view === "months" && (
          <div className="grid h-full grid-cols-3 gap-1.5 pt-1">
            {MONTHS.map((label, i) => {
              const cur = i === cursor.m;
              return (
                <button
                  key={label}
                  type="button"
                  onClick={() => {
                    const p = parseISO(focusDate);
                    setCursor((c) => ({ ...c, m: i }));
                    setFocusDate(toISO(cursor.y, i + 1, Math.min(p?.d ?? 1, daysIn(cursor.y, i))));
                    setView("days");
                  }}
                  className={`border border-ink font-mono text-xs uppercase tracking-widest transition-colors ${cur ? "bg-ink text-paper" : "hover:bg-ink hover:text-paper"}`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}

        {view === "years" && (
          <div className="grid h-full grid-cols-3 gap-1.5 pt-1">
            {Array.from({ length: 12 }, (_, i) => yearStart + i).map((yr) => {
              const cur = yr === cursor.y;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => {
                    const p = parseISO(focusDate);
                    setCursor((c) => ({ ...c, y: yr }));
                    setFocusDate(toISO(yr, cursor.m + 1, Math.min(p?.d ?? 1, daysIn(yr, cursor.m))));
                    setView("months");
                  }}
                  className={`border border-ink font-mono text-sm transition-colors ${cur ? "bg-ink text-paper" : "hover:bg-ink hover:text-paper"}`}
                >
                  {yr}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="mt-1 flex items-center justify-between border-t border-ink pt-1">
        <button type="button" className={footBtn} disabled={isDisabled(today)} onClick={() => pick(today)}>
          Hôm nay
        </button>
        {allowClear && !required && (
          <button
            type="button"
            className={footBtn}
            disabled={!value}
            onClick={() => {
              onChange("");
              setDraft("");
              closeCal(true);
            }}
          >
            Xóa ngày
          </button>
        )}
      </div>
    </div>
  );

  return (
    <div ref={wrapRef} className={`relative ${wrapperClassName}`}>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        placeholder={placeholder}
        value={draft}
        required={required}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        aria-haspopup="dialog"
        aria-expanded={open}
        onChange={(e) => onType(e.target.value)}
        onPaste={onPaste}
        onClick={() => !open && openCal(false)}
        onBlur={(e) => {
          if (popRef.current?.contains(e.relatedTarget as Node | null)) return;
          revertDraft();
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            if (open) {
              focusGridRef.current = true;
              popRef.current?.querySelector<HTMLButtonElement>(`[data-date="${focusDate}"]`)?.focus();
            } else openCal(true);
          } else if (e.key === "Escape" && open) {
            e.preventDefault();
            closeCal();
          }
        }}
        className={`${className} pr-11 ${invalid ? "!border-red-600" : ""}`}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => (open ? closeCal() : openCal(true))}
        aria-label="Mở lịch chọn ngày"
        title="Mở lịch chọn ngày"
        className="absolute inset-y-0 right-0 flex w-11 items-center justify-center transition-colors duration-200 hover:bg-ink hover:text-paper disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-inherit"
      >
        <IconCalendar className="h-5 w-5" />
      </button>
      {popover && typeof document !== "undefined" ? createPortal(popover, document.body) : null}
    </div>
  );
}