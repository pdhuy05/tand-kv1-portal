"use client";

/**
 * Hộp thoại + thông báo riêng cho khu quản trị, thay cho alert()/confirm() của trình duyệt.
 *
 *   const { confirm, alert, toast } = useDialog();
 *
 *   // Hỏi xác nhận (trả về true/false), dùng thay cho window.confirm
 *   if (!(await confirm({ title: "Xóa bài đăng này?", message: "Không thể hoàn tác.", tone: "danger", confirmText: "Xóa bài" }))) return;
 *
 *   // Thông báo nhỏ tự tắt, dùng thay cho alert("Đã lưu")
 *   toast.success("Đã lưu thay đổi.");
 *   toast.error("Không lưu được. Vui lòng thử lại.");
 *
 *   // Hộp thoại chặn màn hình khi cần người dùng đọc kỹ
 *   await alert({ title: "File không hợp lệ", message: "Chỉ nhận .xlsx", tone: "error" });
 *
 * Cũng có thể truyền thẳng một chuỗi: confirm("Xóa mục này?") hoặc alert("Xong").
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

type Tone = "info" | "danger" | "success" | "error";
type DialogOpts = {
  title: string;
  message?: React.ReactNode;
  tone?: Tone;
  confirmText?: string;
  cancelText?: string;
};
type Pending = { id: number; kind: "confirm" | "alert"; opts: DialogOpts; resolve: (v: boolean) => void };

type ToastKind = "success" | "error" | "info";
type ToastItem = { id: number; kind: ToastKind; message: string; title?: string; ms: number };

type Api = {
  confirm: (o: DialogOpts | string) => Promise<boolean>;
  alert: (o: DialogOpts | string) => Promise<void>;
  toast: {
    success: (message: string, title?: string) => void;
    error: (message: string, title?: string) => void;
    info: (message: string, title?: string) => void;
  };
};

// Dùng ngoài Provider thì quay về hộp thoại của trình duyệt, để không bao giờ bị lỗi.
const text = (o: DialogOpts | string) => (typeof o === "string" ? o : o.title);
const fallback: Api = {
  confirm: (o) => Promise.resolve(window.confirm(text(o))),
  alert: (o) => {
    window.alert(text(o));
    return Promise.resolve();
  },
  toast: {
    success: (m) => window.alert(m),
    error: (m) => window.alert(m),
    info: (m) => window.alert(m),
  },
};

const DialogContext = createContext<Api>(fallback);
export const useDialog = () => useContext(DialogContext);

/* ------------------------------------------------------------------ */
/*  Biểu tượng                                                         */
/* ------------------------------------------------------------------ */
function Glyph({ name, className }: { name: "warn" | "check" | "info" | "error" | "close"; className?: string }) {
  const p = {
    warn: (
      <>
        <path d="M10 3 18 17H2L10 3Z" strokeLinejoin="round" />
        <path d="M10 8v4M10 14.5h.01" strokeLinecap="round" />
      </>
    ),
    check: <path d="m4.5 10.5 3.5 3.5 7.5-8" strokeLinecap="round" strokeLinejoin="round" />,
    info: (
      <>
        <circle cx="10" cy="10" r="7.5" />
        <path d="M10 9v5M10 6.5h.01" strokeLinecap="round" />
      </>
    ),
    error: (
      <>
        <circle cx="10" cy="10" r="7.5" />
        <path d="m7.5 7.5 5 5m0-5-5 5" strokeLinecap="round" />
      </>
    ),
    close: <path d="M5 5l10 10M15 5 5 15" strokeLinecap="round" />,
  }[name];
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.75} className={className} aria-hidden>
      {p}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/*  Hộp thoại                                                          */
/* ------------------------------------------------------------------ */
const TONE: Record<Tone, { label: string; glyph: "warn" | "check" | "info" | "error"; edge: string; badge: string; ok: string }> = {
  info: {
    label: "Thông báo",
    glyph: "info",
    edge: "border-ink",
    badge: "bg-ink text-paper",
    ok: "border-ink bg-ink text-paper hover:bg-paper hover:text-ink",
  },
  success: {
    label: "Hoàn tất",
    glyph: "check",
    edge: "border-ink",
    badge: "bg-ink text-paper",
    ok: "border-ink bg-ink text-paper hover:bg-paper hover:text-ink",
  },
  danger: {
    label: "Cảnh báo",
    glyph: "warn",
    edge: "border-accent",
    badge: "bg-accent text-paper",
    ok: "border-accent bg-accent text-paper hover:bg-paper hover:text-accent",
  },
  error: {
    label: "Có lỗi",
    glyph: "error",
    edge: "border-accent",
    badge: "bg-accent text-paper",
    ok: "border-accent bg-accent text-paper hover:bg-paper hover:text-accent",
  },
};

function DialogView({ p, onClose }: { p: Pending; onClose: (result: boolean) => void }) {
  const { kind, opts } = p;
  const isConfirm = kind === "confirm";
  const tone: Tone = opts.tone ?? "info";
  const t = TONE[tone];
  const label = isConfirm && tone === "info" ? "Xác nhận" : t.label;
  const titleId = `adm-dlg-title-${p.id}`;
  const descId = `adm-dlg-desc-${p.id}`;

  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const prevFocus = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Hành động nguy hiểm: đặt sẵn tiêu điểm ở nút Hủy để lỡ tay bấm Enter cũng không xóa nhầm.
    (isConfirm && tone === "danger" ? cancelRef : okRef).current?.focus();
    return () => {
      document.body.style.overflow = prevOverflow;
      prevFocus?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose(false);
      return;
    }
    if (e.key !== "Tab") return;
    // Giữ phím Tab quay vòng trong hộp thoại.
    const items = Array.from(panelRef.current?.querySelectorAll<HTMLElement>("button:not([disabled])") ?? []);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  const okText = opts.confirmText ?? (isConfirm ? (tone === "danger" ? "Xóa" : "Đồng ý") : "Đã hiểu");

  return (
    <div className="fixed inset-0 z-[100] flex items-end justify-center p-4 sm:items-center">
      <div className="adm-fade absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => onClose(false)} aria-hidden />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={opts.message ? descId : undefined}
        onKeyDown={onKeyDown}
        className="adm-pop relative w-full max-w-md border border-ink bg-paper shadow-[6px_6px_0_0_#111111]"
      >
        <div className={`border-b-4 px-4 py-2 font-mono text-[11px] uppercase tracking-widest ${t.edge}`}>{label}</div>

        <div className="flex gap-4 p-5 sm:p-6">
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center ${t.badge}`}>
            <Glyph name={t.glyph} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 id={titleId} className="font-serif text-2xl font-black leading-tight tracking-tight text-[var(--ink)]">
              {opts.title}
            </h2>
            {opts.message && (
              <div id={descId} className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                {opts.message}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-ink bg-[#F5F5F5] p-4 sm:flex-row sm:justify-end">
          {isConfirm && (
            <button
              ref={cancelRef}
              type="button"
              onClick={() => onClose(false)}
              className="min-h-[44px] border border-ink bg-paper px-5 font-mono text-xs uppercase tracking-widest transition-colors duration-150 hover:bg-ink hover:text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {opts.cancelText ?? "Hủy"}
            </button>
          )}
          <button
            ref={okRef}
            type="button"
            onClick={() => onClose(true)}
            className={`min-h-[44px] border px-5 font-mono text-xs uppercase tracking-widest transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${t.ok}`}
          >
            {okText}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Thông báo nhỏ (toast)                                              */
/* ------------------------------------------------------------------ */
const TOAST: Record<ToastKind, { glyph: "check" | "error" | "info"; strip: string; badge: string; bar: string }> = {
  success: { glyph: "check", strip: "bg-ink", badge: "bg-ink text-paper", bar: "bg-ink" },
  error: { glyph: "error", strip: "bg-accent", badge: "bg-accent text-paper", bar: "bg-accent" },
  info: { glyph: "info", strip: "bg-neutral-500", badge: "bg-neutral-500 text-paper", bar: "bg-neutral-500" },
};

function ToastView({ t, onDone }: { t: ToastItem; onDone: () => void }) {
  const s = TOAST[t.kind];
  return (
    <div
      role={t.kind === "error" ? "alert" : "status"}
      className="adm-toast pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden border border-ink bg-paper py-3 pl-5 pr-10 shadow-[4px_4px_0_0_#111111]"
    >
      <span aria-hidden className={`absolute inset-y-0 left-0 w-1.5 ${s.strip}`} />
      <span className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center ${s.badge}`}>
        <Glyph name={s.glyph} className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        {t.title && <p className="font-mono text-[11px] uppercase tracking-widest text-[var(--muted)]">{t.title}</p>}
        <p className="text-sm font-semibold leading-snug text-[var(--ink)]">{t.message}</p>
      </div>
      <button
        type="button"
        onClick={onDone}
        aria-label="Đóng thông báo"
        className="absolute right-1 top-1 flex h-8 w-8 items-center justify-center text-[var(--muted)] transition-colors hover:bg-[var(--page)] hover:text-[var(--ink)]"
      >
        <Glyph name="close" className="h-4 w-4" />
      </button>
      {/* Thanh thời gian: hết thanh thì tự tắt, rê chuột vào thì tạm dừng. */}
      <span aria-hidden onAnimationEnd={onDone} style={{ animationDuration: `${t.ms}ms` }} className={`adm-bar absolute bottom-0 left-0 h-[3px] w-full origin-left ${s.bar}`} />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Provider                                                           */
/* ------------------------------------------------------------------ */
export function AdminDialogProvider({ children }: { children: React.ReactNode }) {
  const [queue, setQueue] = useState<Pending[]>([]);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const idRef = useRef(0);

  const open = useCallback((kind: Pending["kind"], raw: DialogOpts | string) => {
    return new Promise<boolean>((resolve) => {
      const opts = typeof raw === "string" ? { title: raw } : raw;
      setQueue((q) => [...q, { id: ++idRef.current, kind, opts, resolve }]);
    });
  }, []);

  const pushToast = useCallback((kind: ToastKind, message: string, title?: string) => {
    const id = ++idRef.current;
    const ms = kind === "error" ? 6500 : 4000;
    setToasts((l) => [...l.slice(-3), { id, kind, message, title, ms }]);
  }, []);

  const current = queue[0];
  const closeCurrent = useCallback(
    (result: boolean) => {
      if (!current) return;
      current.resolve(result);
      setQueue((q) => q.slice(1));
    },
    [current],
  );

  const api = useMemo<Api>(
    () => ({
      confirm: (o) => open("confirm", o),
      alert: (o) => open("alert", o).then(() => undefined),
      toast: {
        success: (m, title) => pushToast("success", m, title),
        error: (m, title) => pushToast("error", m, title),
        info: (m, title) => pushToast("info", m, title),
      },
    }),
    [open, pushToast],
  );

  return (
    <DialogContext.Provider value={api}>
      {children}

      <style>{`
        @keyframes adm-fade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes adm-pop { from { opacity: 0; transform: translateY(12px) scale(.98) } to { opacity: 1; transform: none } }
        @keyframes adm-toast { from { opacity: 0; transform: translateX(24px) } to { opacity: 1; transform: none } }
        @keyframes adm-bar { from { transform: scaleX(1) } to { transform: scaleX(0) } }
        .adm-fade { animation: adm-fade .15s ease-out }
        .adm-pop { animation: adm-pop .18s cubic-bezier(.2,.8,.2,1) }
        .adm-toast { animation: adm-toast .22s cubic-bezier(.2,.8,.2,1) }
        .adm-bar { animation-name: adm-bar; animation-timing-function: linear; animation-fill-mode: forwards }
        .adm-toast:hover .adm-bar, .adm-toast:focus-within .adm-bar { animation-play-state: paused }
        @media (prefers-reduced-motion: reduce) { .adm-fade, .adm-pop, .adm-toast { animation: none } }
      `}</style>

      {current && <DialogView key={current.id} p={current} onClose={closeCurrent} />}

      <div aria-live="polite" className="pointer-events-none fixed inset-x-4 top-4 z-[110] flex flex-col gap-2 sm:inset-x-auto sm:right-4 sm:w-96">
        {toasts.map((t) => (
          <ToastView key={t.id} t={t} onDone={() => setToasts((l) => l.filter((x) => x.id !== t.id))} />
        ))}
      </div>
    </DialogContext.Provider>
  );
}