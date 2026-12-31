"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";

type Section = { key: string; label: string; description?: string };
type Posting = {
  _id: string;
  title: string;
  content: string;
  fileUrl: string;
  fileType?: string;
  publishedAt: string;
  pinned: boolean;
};
type Block = { x: number; y: number; w: number; h: number; posting: Posting };

function IconPin(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" {...p}>
      <path d="M9.5 2.5 11 4l-1 4 3.5 3.5-1 1-3.7-1.2L5.5 14.5 5 14l3.2-3.3L7 7l1-1 4-1L9.5 2.5Z" />
    </svg>
  );
}
function IconFile(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} {...p}>
      <path d="M6 2.5h5.5L15.5 6.5V16a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
      <path d="M11.5 2.5V6a.5.5 0 0 0 .5.5h3.5" strokeLinejoin="round" />
    </svg>
  );
}
function IconImage(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} {...p}>
      <rect x="2.5" y="3.5" width="15" height="13" rx="1.8" />
      <circle cx="7" cy="8" r="1.4" />
      <path d="M3 15l4.5-4.5a1.5 1.5 0 0 1 2.1 0L13 14M12 11l1.4-1.4a1.5 1.5 0 0 1 2.1 0L17 11.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconX(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} {...p}>
      <path d="M5 5l10 10M15 5 5 15" strokeLinecap="round" />
    </svg>
  );
}
function IconZoom(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} {...p}>
      <circle cx="8.5" cy="8.5" r="5.5" />
      <path d="M17 17l-4-4M8.5 6.5v4M6.5 8.5h4" strokeLinecap="round" />
    </svg>
  );
}
function IconExpand(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} {...p}>
      <path d="M3.5 7.5V4.5a1 1 0 0 1 1-1h3M16.5 7.5V4.5a1 1 0 0 0-1-1h-3M3.5 12.5v3a1 1 0 0 0 1 1h3M16.5 12.5v3a1 1 0 0 1-1 1h-3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconChevronUp(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} {...p}>
      <path d="M5.5 12.5 10 8l4.5 4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconChevronDown(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} {...p}>
      <path d="M5.5 7.5 10 12l4.5-4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconSpinner(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" {...p}>
      <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2.5" />
      <path d="M17.5 10a7.5 7.5 0 0 0-7.5-7.5" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

/** Xem trước tệp Word (.docx) ngay trong trình duyệt bằng mammoth */
function WordPreview({ url, tall }: { url: string; tall?: boolean }) {
  const [html, setHtml] = useState<string | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "unsupported">("loading");
  const isDocx = /\.docx($|\?)/i.test(url);

  useEffect(() => {
    if (!isDocx) {
      setStatus("unsupported");
      return;
    }
    let cancelled = false;
    setStatus("loading");
    setHtml(null);
    (async () => {
      try {
        const [{ default: mammoth }, { default: DOMPurify }, res] = await Promise.all([import("mammoth"), import("dompurify"), fetch(url)]);
        const arrayBuffer = await res.arrayBuffer();
        const result = await mammoth.convertToHtml({ arrayBuffer });
        if (cancelled) return;
        // Lọc HTML trước khi hiện: bỏ script, sự kiện on*, iframe, link javascript:… (tệp Word có thể chứa nội dung độc hại)
        setHtml(DOMPurify.sanitize(result.value, { USE_PROFILES: { html: true }, FORBID_TAGS: ["style", "form", "input", "iframe", "object", "embed"], FORBID_ATTR: ["style"] }));
        setStatus("ok");
      } catch {
        if (!cancelled) setStatus("unsupported");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [url, isDocx]);

  if (status === "loading") {
    return (
      <div className={`flex items-center justify-center gap-2 border border-[var(--line)] bg-[var(--page)] text-sm text-[var(--muted)] ${tall ? "h-full min-h-[40vh]" : "h-40"}`}>
        <IconSpinner className="h-4 w-4 animate-spin" /> Đang đọc văn bản…
      </div>
    );
  }

  if (status === "unsupported" || !html) {
    return (
      <div className={`flex flex-col items-center justify-center gap-3 border border-[var(--line)] bg-[var(--page)] p-6 text-center ${tall ? "h-full min-h-[40vh]" : ""}`}>
        <IconFile className="h-7 w-7 text-[var(--muted)]" />
        <p className="text-sm text-[var(--muted)]">
          {isDocx ? "Không đọc được nội dung tệp này." : "Định dạng này chưa xem trực tiếp được tại đây."}
        </p>
      </div>
    );
  }

  return (
    <div
      className={`${tall ? "h-full overflow-auto" : "max-h-[70vh] overflow-auto"} border border-[var(--line)] bg-paper p-5 text-sm leading-relaxed text-[var(--ink)] sm:p-8 [&_h1]:mb-2 [&_h1]:text-lg [&_h1]:font-bold [&_h2]:mb-2 [&_h2]:text-base [&_h2]:font-bold [&_h3]:mb-1.5 [&_h3]:font-semibold [&_li]:ml-1 [&_ol]:mb-3 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-3 [&_strong]:font-bold [&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:border-[var(--line)] [&_td]:p-1.5 [&_th]:border [&_th]:border-[var(--line)] [&_th]:bg-[var(--page)] [&_th]:p-1.5 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:pl-5`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

const vnDate = (iso: string) => new Date(iso).toLocaleDateString("vi-VN");

function resolveFileType(posting: Posting): "image" | "pdf" | "doc" | "" {
  if (!posting.fileUrl) return "";
  if (posting.fileType === "image" || posting.fileType === "pdf" || posting.fileType === "doc") return posting.fileType;
  const ext = (posting.fileUrl.split("?")[0].split(".").pop() || "").toLowerCase();
  if (["png", "jpg", "jpeg", "webp", "gif"].includes(ext)) return "image";
  if (ext === "pdf") return "pdf";
  if (["doc", "docx", "xls", "xlsx"].includes(ext)) return "doc";
  return "";
}

/** Nhãn + màu theo loại tệp để nhìn danh sách là nhận ra ngay đâu là PDF, ảnh, Word… */
function fileMeta(posting: Posting): { label: string; Icon: typeof IconFile; tone: string } {
  const t = resolveFileType(posting);
  const ext = (posting.fileUrl.split("?")[0].split(".").pop() || "").toLowerCase();
  if (t === "pdf") return { label: "PDF", Icon: IconFile, tone: "border border-ink bg-paper text-ink" };
  if (t === "image") return { label: "Ảnh", Icon: IconImage, tone: "border border-ink bg-paper text-ink" };
  if (t === "doc") {
    const excel = ext === "xls" || ext === "xlsx";
    return { label: excel ? "Excel" : "Word", Icon: IconFile, tone: "border border-ink bg-paper text-ink" };
  }
  return { label: "Thông báo", Icon: IconFile, tone: "border border-ink bg-paper text-ink" };
}

/** Nội dung xem trước — dùng chung cho khung bên phải và modal toàn màn hình */
function FilePreviewBody({ posting, onZoomImage }: { posting: Posting; onZoomImage?: (url: string) => void }) {
  const fileType = resolveFileType(posting);

  if (fileType === "image") {
    return (
      <button
        type="button"
        onClick={() => onZoomImage?.(posting.fileUrl)}
        className="group relative flex h-full w-full cursor-zoom-in items-center justify-center overflow-hidden border border-[var(--line)] bg-[var(--page)]"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={posting.fileUrl} alt={posting.title} className="max-h-full max-w-full object-contain" />
        {onZoomImage && (
          <span className="absolute bottom-3 right-3 flex items-center gap-1.5 bg-black/60 px-2.5 py-1.5 text-xs text-white opacity-0 transition-opacity group-hover:opacity-100">
            <IconZoom className="h-3.5 w-3.5" /> Phóng to
          </span>
        )}
      </button>
    );
  }

  if (fileType === "pdf") {
    return (
      <div className="h-full overflow-hidden border border-[var(--line)] bg-[var(--page)]">
        <object data={`${posting.fileUrl}#toolbar=1`} type="application/pdf" className="h-full min-h-[40vh] w-full">
          {/* Trình duyệt di động thường không nhúng được PDF — vẫn phải có đường xem */}
          <div className="flex h-full min-h-[40vh] flex-col items-center justify-center gap-3 p-6 text-center">
            <IconFile className="h-8 w-8 text-[var(--muted)]" />
            <p className="text-sm text-[var(--muted)]">Trình duyệt này chưa hiển thị PDF ngay tại đây được.</p>
            <a
              href={posting.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 bg-[var(--brand)] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[var(--brand-dark)]"
            >
              Mở file PDF
            </a>
          </div>
        </object>
      </div>
    );
  }

  if (fileType === "doc") {
    return (
      <div className="h-full">
        <WordPreview url={posting.fileUrl} tall />
      </div>
    );
  }
  return null;
}

function ContentBox({ text, className = "" }: { text: string; className?: string }) {
  return (
    <p className={`whitespace-pre-line border border-[var(--line)] bg-[var(--page)]/60 px-4 py-3 text-sm leading-relaxed text-[var(--ink)] ${className}`}>
      {text}
    </p>
  );
}

/** Nội dung của một bài: đoạn mô tả (nếu có) + tệp xem trực tiếp, lấp đầy chiều cao còn lại */
function PostingBody({ posting, onZoomImage }: { posting: Posting; onZoomImage: (url: string) => void }) {
  const hasFile = resolveFileType(posting) !== "";
  if (!hasFile) {
    return posting.content ? (
      <div className="min-h-0 flex-1 overflow-auto">
        <p className="whitespace-pre-line text-[15px] leading-7 text-[var(--ink)]">{posting.content}</p>
      </div>
    ) : (
      <p className="bg-[var(--page)] p-6 text-center text-sm text-[var(--muted)]">Bài này chưa có nội dung.</p>
    );
  }
  return (
    <>
      {posting.content && <ContentBox text={posting.content} className="max-h-32 shrink-0 overflow-auto" />}
      <div className="min-h-[50vh] flex-1 lg:min-h-0">
        <FilePreviewBody posting={posting} onZoomImage={onZoomImage} />
      </div>
    </>
  );
}

function ImageZoom({ url, onClose }: { url: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-[70] flex animate-[fadeIn_0.2s_ease-out] items-center justify-center bg-black/80 p-4"
      onClick={onClose}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={url}
        alt=""
        className="max-h-full max-w-full animate-[scaleIn_0.25s_ease-out] object-contain"
        onClick={(e) => e.stopPropagation()}
      />
      <button
        type="button"
        onClick={onClose}
        className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center bg-white/15 text-white transition hover:bg-white/25"
        aria-label="Đóng"
      >
        <IconX className="h-5 w-5" />
      </button>
    </div>
  );
}

/** Modal xem toàn màn hình — dùng cho điện thoại và khi muốn xem to hơn */
function FullscreenPreview({
  posting,
  onClose,
  onZoomImage,
}: {
  posting: Posting;
  onClose: () => void;
  onZoomImage: (url: string) => void;
}) {
  const [visible, setVisible] = useState(false);
  const meta = fileMeta(posting);

  const handleClose = () => {
    setVisible(false);
    setTimeout(onClose, 200);
  };

  useEffect(() => {
    requestAnimationFrame(() => setVisible(true));
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && handleClose();
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`fixed inset-0 z-[60] flex items-center justify-center p-2 transition-opacity duration-200 sm:p-6 ${visible ? "opacity-100" : "opacity-0"}`}
      role="dialog"
      aria-modal="true"
      aria-label={posting.title}
    >
      <div className="absolute inset-0 bg-black/60" onClick={handleClose} />
      <div
        className={`relative z-10 flex h-full max-h-[96vh] w-full max-w-5xl flex-col overflow-hidden border border-ink bg-paper transition-all duration-300 ease-out ${
          visible ? "translate-y-0 scale-100 opacity-100" : "translate-y-4 scale-[0.97] opacity-0"
        }`}
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-[var(--line)] px-4 py-3 sm:px-5">
          <span className={`flex h-9 w-9 shrink-0 items-center justify-center ${meta.tone}`}>
            <meta.Icon className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-2 text-sm font-bold leading-snug text-[var(--ink)] sm:text-base">{posting.title}</h2>
            <p className="mt-0.5 text-xs text-[var(--muted)]">
              {vnDate(posting.publishedAt)} · {meta.label}
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center bg-[var(--page)] text-[var(--muted)] transition-colors hover:bg-[var(--line)] hover:text-[var(--ink)]"
            aria-label="Đóng"
          >
            <IconX className="h-4.5 w-4.5" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col gap-3 bg-[var(--page)]/40 p-3 sm:p-5">
          <PostingBody posting={posting} onZoomImage={onZoomImage} />
        </div>
      </div>
    </div>
  );
}

function PostingRow({ posting, active, onClick }: { posting: Posting; active: boolean; onClick: () => void }) {
  const meta = fileMeta(posting);
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "true" : undefined}
      className={`group relative flex w-full items-start gap-3 p-3 text-left transition-all duration-200 ${
        active ? "bg-neutral-100" : "hover:bg-neutral-100"
      }`}
    >
      <span
        className={`absolute inset-y-0 left-0 w-1 bg-accent transition-all duration-200 ${
          active ? "scale-y-100 opacity-100" : "scale-y-50 opacity-0"
        }`}
      />
      <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center transition-transform group-hover:scale-105 ${meta.tone}`}>
        <meta.Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className={`line-clamp-2 text-sm font-semibold leading-snug ${active ? "text-ink underline decoration-2 decoration-accent underline-offset-4" : "text-[var(--ink)]"}`}>
          {posting.pinned && <IconPin className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-[var(--amber)]" />}
          {posting.title}
        </span>
        <span className="mt-1 flex items-center gap-1.5 text-xs text-[var(--muted)]">
          <span>{vnDate(posting.publishedAt)}</span>
          <span className="text-[var(--line)]">•</span>
          <span className="font-medium">{meta.label}</span>
        </span>
      </span>
    </button>
  );
}

function NavBtn({ onClick, disabled, label, children }: { onClick: () => void; disabled?: boolean; label: string; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-8 w-8 items-center justify-center text-[var(--muted)] transition-colors hover:bg-[var(--page)] hover:text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-30 disabled:hover:bg-transparent"
    >
      {children}
    </button>
  );
}

function ListWithPreview({
  items,
  page,
  pages,
  onPageChange,
}: {
  items: Posting[];
  page: number;
  pages: number;
  onPageChange: (p: number) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);
  const [fullscreen, setFullscreen] = useState(false);

  // Mỗi lần đổi trang/danh sách: máy tính tự mở sẵn mục đầu tiên để khung bên phải không bị trống.
  useEffect(() => {
    setFullscreen(false);
    const desktop = window.matchMedia("(min-width: 1024px)").matches;
    setSelectedId(desktop && items.length ? items[0]._id : null);
  }, [items]);

  const index = useMemo(() => items.findIndex((it) => it._id === selectedId), [items, selectedId]);
  const selected = index >= 0 ? items[index] : null;

  const select = (id: string) => {
    setSelectedId(id);
    // Điện thoại không có khung bên phải → mở thẳng toàn màn hình cho dễ đọc.
    if (!window.matchMedia("(min-width: 1024px)").matches) setFullscreen(true);
  };
  const go = (delta: number) => {
    const next = items[index + delta];
    if (next) setSelectedId(next._id);
  };

  // Phím ↑/↓ chuyển mục khi đang xem
  useEffect(() => {
    if (!selected || fullscreen || zoomUrl) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const next = items[index + (e.key === "ArrowDown" ? 1 : -1)];
        if (next) {
          e.preventDefault();
          setSelectedId(next._id);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected, fullscreen, zoomUrl, items, index]);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 border border-solid border-[var(--line)] bg-paper p-12 text-center">
        <span className="flex h-12 w-12 items-center justify-center bg-[var(--page)] text-[var(--muted)]">
          <IconFile className="h-6 w-6" />
        </span>
        <p className="text-sm text-[var(--muted)]">Chưa có nội dung nào trong danh mục này.</p>
      </div>
    );
  }

  const meta = selected ? fileMeta(selected) : null;

  return (
    <div className="grid gap-5 lg:grid-cols-[22rem_minmax(0,1fr)] lg:items-start">
      {/* ---------- Danh sách ---------- */}
      <div className="flex flex-col overflow-hidden border border-[var(--line)] bg-paper lg:sticky lg:top-20 lg:max-h-[calc(100vh-6.5rem)]">
        <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
          <p className="text-xs font-bold uppercase tracking-wide text-[var(--muted)]">Danh sách</p>
          <span className="bg-[var(--page)] px-2 py-0.5 text-xs font-bold text-[var(--ink)]">{items.length}</span>
        </div>
        <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2">
          {items.map((it, i) => (
            <div key={it._id} className="animate-[slideUp_0.3s_ease-out_both]" style={{ animationDelay: `${Math.min(i, 10) * 25}ms` }}>
              <PostingRow posting={it} active={it._id === selectedId} onClick={() => select(it._id)} />
            </div>
          ))}
        </div>
        {pages > 1 && (
          <div className="flex items-center justify-between border-t border-[var(--line)] px-3 py-2.5">
            <button
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="px-2.5 py-1.5 text-xs font-semibold text-[var(--muted)] hover:bg-[var(--page)] disabled:opacity-30"
            >
              ← Trước
            </button>
            <span className="text-xs text-[var(--muted)]">
              Trang {page}/{pages}
            </span>
            <button
              disabled={page >= pages}
              onClick={() => onPageChange(page + 1)}
              className="px-2.5 py-1.5 text-xs font-semibold text-[var(--muted)] hover:bg-[var(--page)] disabled:opacity-30"
            >
              Sau →
            </button>
          </div>
        )}
      </div>

      {/* ---------- Khung xem (chỉ máy tính; điện thoại mở toàn màn hình) ---------- */}
      <div className="hidden min-w-0 flex-col overflow-hidden border border-[var(--line)] bg-paper lg:sticky lg:top-20 lg:flex lg:h-[calc(100vh-6.5rem)]">
        {selected && meta ? (
          <div key={selected._id} className="flex min-h-0 flex-1 animate-[slideUp_0.25s_ease-out] flex-col">
            <div className="flex shrink-0 items-start gap-3 border-b border-[var(--line)] px-5 py-4">
              <span className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center ${meta.tone}`}>
                <meta.Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="font-serif text-xl font-bold leading-snug text-[var(--ink)]">
                  {selected.pinned && <IconPin className="mr-1.5 inline h-4 w-4 align-[-2px] text-[var(--amber)]" />}
                  {selected.title}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  {vnDate(selected.publishedAt)} · {meta.label}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <span className="mr-1 text-xs tabular-nums text-[var(--muted)]">
                  {index + 1}/{items.length}
                </span>
                <NavBtn label="Mục trước (↑)" onClick={() => go(-1)} disabled={index <= 0}>
                  <IconChevronUp className="h-4 w-4" />
                </NavBtn>
                <NavBtn label="Mục sau (↓)" onClick={() => go(1)} disabled={index >= items.length - 1}>
                  <IconChevronDown className="h-4 w-4" />
                </NavBtn>
                {resolveFileType(selected) !== "" && (
                  <NavBtn label="Xem toàn màn hình" onClick={() => setFullscreen(true)}>
                    <IconExpand className="h-4 w-4" />
                  </NavBtn>
                )}
                <NavBtn label="Đóng" onClick={() => setSelectedId(null)}>
                  <IconX className="h-4 w-4" />
                </NavBtn>
              </div>
            </div>
            <div className="flex min-h-0 flex-1 flex-col gap-3 p-4">
              <PostingBody posting={selected} onZoomImage={setZoomUrl} />
            </div>
          </div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
            <span className="flex h-14 w-14 items-center justify-center bg-[var(--page)] text-[var(--muted)]">
              <IconFile className="h-7 w-7" />
            </span>
            <div>
              <p className="text-sm font-semibold text-[var(--ink)]">Chọn một mục để xem</p>
              <p className="mt-1 text-xs text-[var(--muted)]">Nhấn vào mục ở danh sách bên trái, hoặc dùng phím ↑ ↓.</p>
            </div>
          </div>
        )}
      </div>

      {fullscreen && selected && (
        <FullscreenPreview posting={selected} onClose={() => setFullscreen(false)} onZoomImage={setZoomUrl} />
      )}
      {zoomUrl && <ImageZoom url={zoomUrl} onClose={() => setZoomUrl(null)} />}
    </div>
  );
}

function BlockCard({ posting, onOpen }: { posting: Posting; onOpen: () => void }) {
  const fileType = resolveFileType(posting);
  return (
    <article className="flex h-full flex-col overflow-hidden border border-[var(--line)] bg-paper transition-shadow">
      <div className="flex items-start justify-between gap-2 p-4 pb-2">
        <div className="min-w-0">
          <h2 className="font-serif text-base font-bold leading-snug text-[var(--ink)]">
            {posting.pinned && <IconPin className="mr-1 inline h-3.5 w-3.5 align-[-2px] text-[var(--amber)]" />}
            {posting.title}
          </h2>
          <span className="text-[11px] text-[var(--muted)]">{vnDate(posting.publishedAt)}</span>
        </div>
        <button
          type="button"
          onClick={onOpen}
          className="flex h-7 w-7 shrink-0 items-center justify-center text-[var(--muted)] transition-colors hover:bg-[var(--page)] hover:text-[var(--brand)]"
          aria-label="Xem toàn màn hình"
          title="Xem toàn màn hình"
        >
          <IconExpand className="h-4 w-4" />
        </button>
      </div>

      {fileType === "image" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={posting.fileUrl} alt={posting.title} onClick={onOpen} className="min-h-0 w-full flex-1 cursor-pointer object-cover" />
      )}
      {fileType === "pdf" && (
        <object data={`${posting.fileUrl}#toolbar=0`} type="application/pdf" className="min-h-0 w-full flex-1">
          <div className="flex h-full min-h-[10rem] flex-col items-center justify-center gap-2 bg-[var(--page)] p-3 text-center">
            <IconFile className="h-5 w-5 text-[var(--muted)]" />
            <button type="button" onClick={onOpen} className="text-xs font-semibold text-[var(--brand)] hover:underline">
              Xem file PDF
            </button>
          </div>
        </object>
      )}
      {fileType === "doc" && (
        <div className="min-h-0 flex-1 overflow-auto px-4 pb-3 pt-1">
          <WordPreview url={posting.fileUrl} />
        </div>
      )}
      {!fileType && (
        <div className="min-h-0 flex-1 overflow-auto px-4 pb-3">
          {posting.content && <p className="whitespace-pre-line text-xs leading-relaxed text-[var(--ink)]">{posting.content}</p>}
        </div>
      )}
    </article>
  );
}

export default function SectionPage() {
  const params = useParams<{ key: string }>();
  const key = String(params.key || "");

  const [section, setSection] = useState<Section | null>(null);
  const [notFound, setNotFound] = useState(false);

  const [blocks, setBlocks] = useState<Block[] | null>(null);
  const [cols, setCols] = useState(12);
  const [rowHeight, setRowHeight] = useState(36);

  const [items, setItems] = useState<Posting[]>([]);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);

  // Xem toàn màn hình cho chế độ layout tùy chỉnh
  const [openPosting, setOpenPosting] = useState<Posting | null>(null);
  const [zoomUrl, setZoomUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/sections")
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        const found = (d.items || []).find((s: Section) => s.key === key);
        if (!found) setNotFound(true);
        else setSection(found);
      });
    return () => {
      cancelled = true;
    };
  }, [key]);

  useEffect(() => {
    if (!section) return;
    let cancelled = false;
    fetch(`/api/sections/${section.key}/layout`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setCols(d.cols || 12);
        setRowHeight(d.rowHeight || 36);
        setBlocks(d.blocks || []);
      });
    return () => {
      cancelled = true;
    };
  }, [section]);

  useEffect(() => {
    if (!section || blocks === null || blocks.length > 0) return;
    let cancelled = false;
    setLoading(true);
    fetch(`/api/postings?section=${encodeURIComponent(section.key)}&page=${page}&limit=20`)
      .then((r) => r.json())
      .then((d) => {
        if (cancelled) return;
        setItems(d.items || []);
        setPages(d.pages || 1);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [section, blocks, page]);

  if (notFound) {
    return (
      <main className="mx-auto max-w-screen-xl px-4 py-16 text-center">
        <h1 className="font-serif text-4xl font-black tracking-tighter lg:text-5xl">Không tìm thấy danh mục này.</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">Danh mục có thể đã bị ẩn hoặc gỡ bỏ.</p>
      </main>
    );
  }

  const hasLayout = blocks !== null && blocks.length > 0;
  const gap = section?.description ? "mt-5" : ""; // khoảng cách phía trên danh sách: chỉ cần khi có dòng mô tả

  return (
    <main className="mx-auto max-w-screen-xl px-4 py-6 sm:py-8">
      {/* Tên chuyên mục đã có ở menu và thẻ trình duyệt nên không in lại cỡ khổng lồ nữa (chiếm cả màn hình đầu, đẩy bài xuống dưới).
          Vẫn giữ một h1 ẩn để trình đọc màn hình và công cụ tìm kiếm biết tiêu đề của trang. */}
      <h1 className="sr-only">{section?.label || "Danh mục"}</h1>
      {section?.description && (
        <p className="max-w-3xl border-l-4 border-ink pl-4 font-body text-base leading-relaxed text-neutral-700">{section.description}</p>
      )}

      {blocks === null && (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--muted)]">
          <IconSpinner className="h-5 w-5 animate-spin text-[var(--brand)]" /> Đang tải…
        </div>
      )}

      {hasLayout && (
        <div className={`${gap} grid gap-4`} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: `${rowHeight}px` }}>
          {blocks!.map((b, i) => (
            <div key={i} style={{ gridColumn: `${b.x + 1} / span ${b.w}`, gridRow: `${b.y + 1} / span ${b.h}` }}>
              <BlockCard posting={b.posting} onOpen={() => setOpenPosting(b.posting)} />
            </div>
          ))}
        </div>
      )}

      {blocks !== null && !hasLayout && (
        <div className={gap}>
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-[var(--muted)]">
              <IconSpinner className="h-5 w-5 animate-spin text-[var(--brand)]" /> Đang tải…
            </div>
          ) : (
            <ListWithPreview items={items} page={page} pages={pages} onPageChange={setPage} />
          )}
        </div>
      )}

      {openPosting && <FullscreenPreview posting={openPosting} onClose={() => setOpenPosting(null)} onZoomImage={setZoomUrl} />}
      {zoomUrl && <ImageZoom url={zoomUrl} onClose={() => setZoomUrl(null)} />}
    </main>
  );
}