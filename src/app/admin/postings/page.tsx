"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAdminKey } from "../AdminShell";
import { useDialog } from "../AdminDialog";
import DatePicker from "@/components/DatePicker";
import Pagination, { usePaging } from "@/components/Pagination";

type Section = { _id: string; key: string; label: string; description?: string; active: boolean; postingCount: number };
type Posting = {
  _id: string;
  sectionKey: string;
  title: string;
  content: string;
  fileUrl: string;
  fileType: string;
  publishedAt: string;
  expiresAt: string | null;
  pinned: boolean;
  active: boolean;
};
type FormState = {
  title: string;
  content: string;
  fileUrl: string;
  fileType: string;
  fileName: string; // chỉ dùng để hiển thị tên file vừa tải lên, không gửi lên server
  publishedAt: string;
  expiresAt: string;
  pinned: boolean;
};
type Filter = "all" | "live" | "hidden" | "expired";

/* ---------- Biểu tượng ---------- */
function IconPlus(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} {...p}>
      <path d="M10 4.5v11M4.5 10h11" strokeLinecap="round" />
    </svg>
  );
}
function IconPencil(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} {...p}>
      <path d="M13.5 3.5 16.5 6.5 7 16H4v-3l9.5-9.5Z" strokeLinejoin="round" />
    </svg>
  );
}
function IconTrash(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} {...p}>
      <path d="M4.5 6h11M8 6V4.5h4V6M6 6l.6 10a1 1 0 0 0 1 .95h4.8a1 1 0 0 0 1-.95L14 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconPin(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" {...p}>
      <path d="M9.5 2.5 11 4l-1 4 3.5 3.5-1 1-3.7-1.2L5.5 14.5 5 14l3.2-3.3L7 7l1-1 4-1L9.5 2.5Z" />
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
function IconUploadCloud(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} {...p}>
      <path
        d="M6 14.5a3.3 3.3 0 0 1-.6-6.55 4 4 0 0 1 7.72-1.5A3.25 3.25 0 0 1 14.5 12.9M10 8.5v6M7.3 11.2 10 8.5l2.7 2.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
function IconFileCheck(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.7} {...p}>
      <path d="M6 2.5h5.5L15.5 6.5V16a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
      <path d="M11.5 2.5V6a.5.5 0 0 0 .5.5h3.5" strokeLinejoin="round" />
      <path d="m7.2 11 1.8 1.8 3.3-3.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconDoc(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} {...p}>
      <path d="M6 2.5h5.5L15.5 6.5V16a1 1 0 0 1-1 1h-8.5a1 1 0 0 1-1-1V3.5a1 1 0 0 1 1-1Z" strokeLinejoin="round" />
      <path d="M7.5 10h5M7.5 13h5" strokeLinecap="round" />
    </svg>
  );
}
function IconSearch(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} {...p}>
      <circle cx="9" cy="9" r="5.5" />
      <path d="m13.2 13.2 3.3 3.3" strokeLinecap="round" />
    </svg>
  );
}
function IconExternal(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} {...p}>
      <path d="M8 12 16 4M9.5 4H16v6.5M15 11v4a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/* ---------- Kiểu dùng chung ---------- */
const btnPrimary =
  "inline-flex min-h-[40px] items-center gap-2 bg-[var(--brand)] px-4 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-dark)] disabled:cursor-not-allowed disabled:opacity-40";
const btnGhost =
  "inline-flex min-h-[40px] items-center gap-2 border border-[var(--line)] px-4 text-sm font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--page)]";
const fieldFocus = "focus:border-[var(--brand)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]/20";
const input = `w-full border border-[var(--line)] bg-paper px-3 text-sm transition-colors ${fieldFocus}`;
const labelCls = "block text-sm font-semibold text-[var(--ink)]";
const hintCls = "mt-1 text-xs text-[var(--muted)]";
const errCls = "mt-1.5 text-xs font-semibold text-red-700";
const chip = "inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide";

const TYPE_LABEL: Record<string, string> = { pdf: "PDF", image: "Ảnh", doc: "Word/Excel" };
const FILE_SHORT: Record<string, string> = { pdf: "PDF", image: "ẢNH", doc: "DOC" };
const MAX_BYTES = 15 * 1024 * 1024;

/* ---------- Ngày tháng ---------- */
const pad = (n: number) => String(n).padStart(2, "0");
/** ISO → "yyyy-mm-dd" theo giờ máy người dùng (dùng cho ô chọn ngày) */
const toDateInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};
const vnDate = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};
/** Hết hạn = hết ngày đã chọn (23:59:59 giờ máy người dùng), để bài còn hiển thị suốt ngày đó */
const endOfDay = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return new Date(y, m - 1, day, 23, 59, 59).toISOString();
};

const makeEmptyForm = (): FormState => ({
  title: "",
  content: "",
  fileUrl: "",
  fileType: "",
  fileName: "",
  publishedAt: toDateInput(new Date().toISOString()),
  expiresAt: "",
  pinned: false,
});

const toPayload = (f: FormState) => ({
  title: f.title,
  content: f.content,
  fileUrl: f.fileUrl,
  fileType: f.fileType,
  publishedAt: f.publishedAt,
  expiresAt: f.expiresAt ? endOfDay(f.expiresAt) : "",
  pinned: f.pinned,
});

const isExpired = (p: Posting) => !!p.expiresAt && new Date(p.expiresAt).getTime() < Date.now();

/** Bỏ dấu + chữ thường, để tìm "niem yet" vẫn ra "Niêm yết" */
const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

/* ---------- Thành phần nhỏ ---------- */
function Switch({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 border border-ink transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${checked ? "bg-ink" : "bg-paper"}`}
    >
      <span className={`absolute top-[3px] h-4 w-4 transition-all ${checked ? "left-6 bg-paper" : "left-0.5 bg-ink"}`} />
    </button>
  );
}

/** Ô đính kèm: đã tải file lên thì hiện thẻ file (có nút Gỡ); chưa có thì hiện vùng kéo-thả + ô dán link ngoài. */
function FileField({
  form,
  uploading,
  onFile,
  onChange,
}: {
  form: FormState;
  uploading: boolean;
  onFile: (f: File) => void;
  onChange: (patch: Partial<FormState>) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const uploaded = !!(form.fileUrl && form.fileType);
  const linkBad = !!form.fileUrl && !form.fileType && !/^(https?:\/\/|\/)/i.test(form.fileUrl.trim());

  return (
    <div>
      <p className={labelCls}>
        File đính kèm <span className="font-normal text-[var(--muted)]">(tùy chọn)</span>
      </p>

      {uploaded ? (
        <div className="mt-1.5 flex flex-wrap items-center gap-3 border border-[var(--line)] bg-paper px-3 py-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center bg-[var(--page)]">
            <IconFileCheck className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1 basis-40">
            <p className="truncate text-sm font-medium text-[var(--ink)]">{form.fileName || "Tệp đã tải lên"}</p>
            <p className="text-xs text-[var(--muted)]">{TYPE_LABEL[form.fileType] || form.fileType}</p>
          </div>
          <a href={form.fileUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:underline">
            Xem <IconExternal className="h-3.5 w-3.5" />
          </a>
          <button
            type="button"
            onClick={() => onChange({ fileUrl: "", fileType: "", fileName: "" })}
            className="min-h-[36px] px-3 text-sm font-semibold text-[var(--muted)] hover:bg-red-50 hover:text-red-700"
          >
            Gỡ file
          </button>
        </div>
      ) : (
        <>
          <div
            role="button"
            tabIndex={0}
            aria-label="Chọn tệp để tải lên"
            onClick={() => !uploading && ref.current?.click()}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                if (!uploading) ref.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              const f = e.dataTransfer.files?.[0];
              if (f) onFile(f);
            }}
            className={`mt-1.5 flex cursor-pointer items-center gap-3 border-2 border-dashed px-4 py-4 transition-colors ${
              dragOver ? "border-[var(--brand)] bg-[var(--brand)]/5" : "border-[var(--line)] bg-paper hover:border-[var(--brand)]/60 hover:bg-[var(--page)]"
            }`}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-[var(--page)] text-[var(--muted)]">
              {uploading ? <IconSpinner className="h-5 w-5 animate-spin" /> : <IconUploadCloud className="h-5 w-5" />}
            </span>
            {uploading ? (
              <p className="text-sm font-medium text-[var(--muted)]">Đang tải lên…</p>
            ) : (
              <p className="text-sm text-[var(--muted)]">
                Kéo-thả file vào đây hoặc <span className="font-semibold text-[var(--ink)] underline underline-offset-2">chọn tệp</span>
                <span className="block text-xs">PDF, ảnh, Word/Excel, tối đa 15MB</span>
              </p>
            )}
            <input
              ref={ref}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.doc,.docx,.xls,.xlsx"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onFile(f);
                e.target.value = "";
              }}
              disabled={uploading}
              className="hidden"
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <label htmlFor="posting-link" className="shrink-0 text-xs font-semibold text-[var(--muted)]">
              Hoặc dán link ngoài
            </label>
            <input
              id="posting-link"
              value={form.fileUrl}
              onChange={(e) => onChange({ fileUrl: e.target.value, fileType: "", fileName: "" })}
              placeholder="https://…"
              spellCheck={false}
              aria-invalid={linkBad || undefined}
              className={`${input} h-10 min-w-0 flex-1 basis-56 ${linkBad ? "border-red-600" : ""}`}
            />
          </div>
          {linkBad && <p className={errCls}>Link cần bắt đầu bằng http:// hoặc https://</p>}
        </>
      )}
    </div>
  );
}

/** Form dùng chung cho cả đăng bài mới và sửa bài */
function PostingForm({
  form,
  setForm,
  uploading,
  onFile,
  onSubmit,
  onCancel,
  submitLabel,
  busy,
  idPrefix,
}: {
  form: FormState;
  setForm: (f: FormState) => void;
  uploading: boolean;
  onFile: (f: File) => void;
  onSubmit: () => void;
  onCancel: () => void;
  submitLabel: string;
  busy: boolean;
  idPrefix: string;
}) {
  const set = (patch: Partial<FormState>) => setForm({ ...form, ...patch });
  const dateError = !!form.expiresAt && !!form.publishedAt && form.expiresAt < form.publishedAt;
  const linkBad = !!form.fileUrl && !form.fileType && !/^(https?:\/\/|\/)/i.test(form.fileUrl.trim());
  const canSubmit = form.title.trim() !== "" && form.publishedAt !== "" && !dateError && !linkBad && !uploading && !busy;

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canSubmit) onSubmit();
      }}
      className="space-y-5"
    >
      <div>
        <label htmlFor={`${idPrefix}-title`} className={labelCls}>
          Tiêu đề
        </label>
        <input
          id={`${idPrefix}-title`}
          value={form.title}
          onChange={(e) => set({ title: e.target.value })}
          placeholder="Ví dụ: Niêm yết danh sách chủ nợ vụ việc số 12/2026"
          autoFocus
          required
          className={`${input} mt-1.5 h-10`}
        />
      </div>

      <div>
        <label htmlFor={`${idPrefix}-content`} className={labelCls}>
          Nội dung tóm tắt <span className="font-normal text-[var(--muted)]">(tùy chọn)</span>
        </label>
        <textarea
          id={`${idPrefix}-content`}
          value={form.content}
          onChange={(e) => set({ content: e.target.value })}
          rows={3}
          className={`${input} mt-1.5 py-2`}
        />
        <p className={hintCls}>Hiện dưới tiêu đề ở trang công khai, dạng văn bản thường.</p>
      </div>

      <FileField form={form} uploading={uploading} onFile={onFile} onChange={set} />

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-pub`} className={labelCls}>
            Ngày đăng
          </label>
          <DatePicker id={`${idPrefix}-pub`} value={form.publishedAt} onChange={(v) => set({ publishedAt: v })} required className={`${input} h-10`} wrapperClassName="mt-1.5" />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-exp`} className={labelCls}>
            Hết hạn <span className="font-normal text-[var(--muted)]">(tùy chọn)</span>
          </label>
          <DatePicker
            id={`${idPrefix}-exp`}
            value={form.expiresAt}
            min={form.publishedAt || undefined}
            onChange={(v) => set({ expiresAt: v })}
            aria-invalid={dateError || undefined}
            className={`${input} h-10 ${dateError ? "border-red-600" : ""}`}
            wrapperClassName="mt-1.5"
          />
          {dateError ? <p className={errCls}>Ngày hết hạn phải từ ngày đăng trở đi.</p> : <p className={hintCls}>Bài ẩn khỏi trang công khai sau hết ngày này. Để trống nếu không hết hạn.</p>}
        </div>
      </div>

      <label className="flex cursor-pointer items-center gap-3">
        <Switch checked={form.pinned} onChange={(v) => set({ pinned: v })} label="Ghim lên đầu danh sách" />
        <span>
          <span className="block text-sm font-semibold text-[var(--ink)]">Ghim lên đầu danh sách</span>
          <span className="block text-xs text-[var(--muted)]">Bài ghim luôn nằm trên cùng ở trang công khai.</span>
        </span>
      </label>

      <div className="flex flex-wrap gap-2">
        <button className={btnPrimary} disabled={!canSubmit}>
          {busy ? <IconSpinner className="h-4 w-4 animate-spin" /> : null}
          {submitLabel}
        </button>
        <button type="button" onClick={onCancel} className={btnGhost}>
          Hủy
        </button>
      </div>
    </form>
  );
}

/** Ô vuông bên trái mỗi bài: loại file, bấm để mở file */
function FileBadge({ p }: { p: Posting }) {
  const cls = "flex h-11 w-11 shrink-0 items-center justify-center border text-[10px] font-bold tracking-wide";
  if (!p.fileUrl) {
    return (
      <span className={`${cls} border-[var(--line)] bg-[var(--page)] text-[var(--muted)]`} title="Bài chỉ có văn bản">
        <IconDoc className="h-5 w-5" />
      </span>
    );
  }
  const label = p.fileType ? FILE_SHORT[p.fileType] || p.fileType.toUpperCase() : "LINK";
  return (
    <a href={p.fileUrl} target="_blank" rel="noreferrer" title="Mở file đính kèm" className={`${cls} border-ink bg-paper text-[var(--ink)] transition-colors hover:bg-ink hover:text-paper`}>
      {label}
    </a>
  );
}

function IconCalendar(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} {...p}>
      <rect x="3.5" y="4.5" width="13" height="12" rx="1" />
      <path d="M3.5 8.5h13M7 3v3M13 3v3" strokeLinecap="round" />
    </svg>
  );
}
function IconClock(p: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.6} {...p}>
      <circle cx="10" cy="10" r="6.5" />
      <path d="M10 6.5V10l2.3 1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Nhãn trạng thái của một bài: đang hiện / đã ẩn / hết hạn */
function StatusPill({ active, expired }: { active: boolean; expired: boolean }) {
  const [text, cls] = !active
    ? ["Đã ẩn", "border-neutral-300 bg-[var(--page)] text-neutral-500"]
    : expired
      ? ["Hết hạn", "border-amber-600/40 bg-amber-500/10 text-amber-800"]
      : ["Đang hiện", "border-green-700/35 bg-green-700/10 text-green-800"];
  return (
    <span className={`inline-flex items-center gap-1.5 border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${cls}`}>
      <i className="h-1.5 w-1.5 bg-current" />
      {text}
    </span>
  );
}

/** Danh sách chuyên mục dạng cột: cuộn được, có ô tìm khi có nhiều chuyên mục */
function SectionList({ sections, sectionKey, onSelect }: { sections: Section[]; sectionKey: string; onSelect: (k: string) => void }) {
  const [q, setQ] = useState("");
  const f = fold(q.trim());
  const list = f ? sections.filter((s) => fold(s.label).includes(f) || fold(s.key).includes(f)) : sections;
  const showSearch = sections.length > 6;
  return (
    <nav aria-label="Chuyên mục" className="border border-[var(--line)] border-t-4 border-t-ink bg-paper lg:sticky lg:top-20">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--line)] px-4 py-3">
        <h3 className="font-serif text-lg font-black">Chuyên mục</h3>
        <Link href="/admin/sections" className="text-xs font-semibold text-[var(--muted)] underline-offset-2 hover:text-[var(--ink)] hover:underline">
          Quản lý
        </Link>
      </div>
      {showSearch && (
        <div className="relative border-b border-[var(--line)] p-2">
          <IconSearch className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Tìm chuyên mục…"
            aria-label="Tìm chuyên mục"
            className={`${input} h-9 pl-8`}
          />
        </div>
      )}
      <ul role="tablist" aria-orientation="vertical" className="max-h-[calc(100vh-17rem)] overflow-y-auto py-1">
        {list.map((s) => {
          const on = s.key === sectionKey;
          return (
            <li key={s._id}>
              <button
                role="tab"
                aria-selected={on}
                onClick={() => onSelect(s.key)}
                className={`relative flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left text-sm transition-colors ${
                  on ? "bg-ink font-semibold text-paper" : "text-[var(--ink)] hover:bg-[var(--page)]"
                }`}
              >
                {on && <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-accent" />}
                <span className="min-w-0 flex-1 truncate">{s.label}</span>
                {!s.active && <span className={`shrink-0 text-[10px] font-medium uppercase ${on ? "text-paper/70" : "text-[var(--muted)]"}`}>ẩn</span>}
                <span className={`shrink-0 font-mono text-xs ${on ? "text-paper/80" : "text-[var(--muted)]"}`}>{s.postingCount}</span>
              </button>
            </li>
          );
        })}
        {list.length === 0 && <li className="px-4 py-4 text-sm text-[var(--muted)]">Không có chuyên mục phù hợp.</li>}
      </ul>
    </nav>
  );
}

export default function PostingsPage() {
  const { key } = useAdminKey();
  const { confirm, toast } = useDialog();
  const [sections, setSections] = useState<Section[]>([]);
  const [sectionsLoaded, setSectionsLoaded] = useState(false);
  const [sectionKey, setSectionKey] = useState("");
  const [items, setItems] = useState<Posting[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState<FormState>(makeEmptyForm);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<FormState>(makeEmptyForm);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const reqId = useRef(0);

  const headers = { "x-admin-key": key, "Content-Type": "application/json" };

  async function api(method: "POST" | "PATCH" | "DELETE", body: unknown, fallback: string) {
    const r = await fetch("/api/admin/postings", { method, headers, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || fallback);
    return d;
  }

  async function loadSections(initial = false) {
    try {
      const r = await fetch("/api/admin/sections", { headers: { "x-admin-key": key } });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Không tải được danh sách chuyên mục.");
      const list: Section[] = d.items || [];
      setSections(list);
      if (initial) {
        // Mở thẳng chuyên mục được chọn từ trang "Chuyên mục trang chủ" (?section=...), nếu không có thì lấy mục đầu tiên
        const wanted = new URLSearchParams(window.location.search).get("section");
        const first = list.find((s) => s.key === wanted) ?? list[0];
        if (first) {
          setLoading(true);
          setSectionKey(first.key);
        }
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if (initial) setSectionsLoaded(true);
    }
  }

  // Đổi chuyên mục thì hiện vòng xoay; các lần làm mới sau khi ghim/ẩn/sửa chạy ngầm để danh sách không nháy.
  async function load(spinner = false) {
    if (!sectionKey) return;
    const id = ++reqId.current;
    if (spinner) setLoading(true);
    try {
      const r = await fetch(`/api/admin/postings?section=${encodeURIComponent(sectionKey)}`, { headers: { "x-admin-key": key } });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Không tải được danh sách bài.");
      if (id === reqId.current) setItems(d.items);
    } catch (e) {
      if (id === reqId.current) setError((e as Error).message);
    } finally {
      if (spinner && id === reqId.current) setLoading(false);
    }
  }

  useEffect(() => {
    if (key) loadSections(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (key && sectionKey) {
      setItems([]);
      load(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, sectionKey]);

  function selectSection(k: string) {
    if (k === sectionKey) return;
    setItems([]);
    setLoading(true);
    setSectionKey(k);
    setAdding(false);
    setEditingId(null);
    setQuery("");
    setFilter("all");
    setError("");
    window.history.replaceState(null, "", `?section=${encodeURIComponent(k)}`);
  }

  async function uploadFile(file: File, target: "create" | "edit") {
    if (file.size > MAX_BYTES) {
      toast.error("File vượt quá 15MB.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const body = new FormData();
      body.append("file", file);
      const r = await fetch("/api/admin/postings/upload", { method: "POST", headers: { "x-admin-key": key }, body });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Tải file lên thất bại.");
      const setter = target === "create" ? setForm : setEditForm;
      setter((prev) => ({ ...prev, fileUrl: d.url, fileType: d.fileType, fileName: d.originalName || "" }));
      toast.success("Đã tải file lên.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setUploading(false);
    }
  }

  function openAdd() {
    setEditingId(null);
    setForm(makeEmptyForm());
    setAdding(true);
  }
  function closeAdd() {
    setAdding(false);
    setForm(makeEmptyForm());
  }

  async function createPosting() {
    setCreating(true);
    setError("");
    try {
      await api("POST", { sectionKey, ...toPayload(form) }, "Không đăng được bài.");
      closeAdd();
      await Promise.all([load(), loadSections()]);
      toast.success("Đã đăng bài.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function patch(id: string, body: Record<string, unknown>) {
    setBusyId(id);
    setError("");
    try {
      await api("PATCH", { id, ...body }, "Không cập nhật được.");
      await load();
      toast.success("Đã cập nhật bài đăng.");
      return true;
    } catch (e) {
      toast.error((e as Error).message);
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function remove(p: Posting) {
    const ok = await confirm({
      title: `Xóa bài "${p.title}"?`,
      message: "Bài đăng sẽ bị xóa vĩnh viễn và không thể khôi phục.",
      tone: "danger",
      confirmText: "Xóa bài",
    });
    if (!ok) return;
    setBusyId(p._id);
    setError("");
    try {
      await api("DELETE", { id: p._id }, "Không xóa được.");
      await Promise.all([load(), loadSections()]);
      toast.success("Đã xóa bài đăng.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  function startEdit(p: Posting) {
    setAdding(false);
    setEditingId(p._id);
    setEditForm({
      title: p.title,
      content: p.content,
      fileUrl: p.fileUrl,
      fileType: p.fileType || "",
      fileName: "",
      publishedAt: toDateInput(p.publishedAt),
      expiresAt: toDateInput(p.expiresAt),
      pinned: p.pinned,
    });
  }

  async function saveEdit(p: Posting) {
    const body: Record<string, unknown> = toPayload(editForm);
    // Ngày không đổi thì không gửi lại, để giữ nguyên giờ đã lưu trước đó
    if (editForm.publishedAt === toDateInput(p.publishedAt)) delete body.publishedAt;
    if (editForm.expiresAt === toDateInput(p.expiresAt)) delete body.expiresAt;
    setSaving(true);
    const ok = await patch(p._id, body);
    setSaving(false);
    if (ok) setEditingId(null);
  }

  /* ---------- Số liệu và bộ lọc ---------- */
  const counts = useMemo(() => {
    const c = { all: items.length, live: 0, hidden: 0, expired: 0 };
    for (const p of items) {
      if (!p.active) c.hidden++;
      else if (isExpired(p)) c.expired++;
      else c.live++;
    }
    return c;
  }, [items]);

  const visible = useMemo(() => {
    const q = fold(query.trim());
    return items.filter((p) => {
      if (q && !fold(p.title).includes(q)) return false;
      if (filter === "live") return p.active && !isExpired(p);
      if (filter === "hidden") return !p.active;
      if (filter === "expired") return p.active && isExpired(p);
      return true;
    });
  }, [items, query, filter]);

  // Phân trang: đổi chuyên mục / bộ lọc / từ khóa thì tự về trang 1
  const paging = usePaging(visible, [10, 20, 50], `${sectionKey}|${filter}|${query}`);

  const cur = sections.find((s) => s.key === sectionKey);

  if (!sectionsLoaded) {
    return (
      <div className="flex items-center gap-2 text-sm text-[var(--muted)]">
        <IconSpinner className="h-4 w-4 animate-spin" /> Đang tải…
      </div>
    );
  }

  if (sections.length === 0) {
    return (
      <main className="max-w-5xl">
        {error && (
          <p role="alert" className="mb-4 border border-red-300 bg-red-50 p-3.5 text-sm text-red-800">
            {error}
          </p>
        )}
        <div className="border border-[var(--line)] bg-paper p-6 text-sm text-[var(--muted)]">
          Chưa có chuyên mục nào để đăng bài. Hãy tạo chuyên mục đầu tiên ở{" "}
          <Link href="/admin/sections" className="font-semibold text-[var(--ink)] underline underline-offset-2">
            Chuyên mục trang chủ
          </Link>
          .
        </div>
      </main>
    );
  }

  const cells: { id: Filter; label: string; n: number; dot: string }[] = [
    { id: "all", label: "Tất cả", n: counts.all, dot: "bg-ink" },
    { id: "live", label: "Đang hiển thị", n: counts.live, dot: "bg-green-600" },
    { id: "hidden", label: "Đã ẩn", n: counts.hidden, dot: "bg-neutral-400" },
    { id: "expired", label: "Hết hạn", n: counts.expired, dot: "bg-amber-500" },
  ];
  const filtered = query.trim() !== "" || filter !== "all";

  return (
    <main className="max-w-6xl">
      {error && (
        <p role="alert" className="mb-4 border border-red-300 bg-red-50 p-3.5 text-sm text-red-800">
          {error}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-12">
        {/* ================= Chọn chuyên mục: cột trái (máy tính) ================= */}
        <aside className="hidden lg:col-span-3 lg:block lg:self-start">
          <SectionList sections={sections} sectionKey={sectionKey} onSelect={selectSection} />
        </aside>

        <div className="min-w-0 space-y-4 lg:col-span-9">
          {/* Chọn chuyên mục: danh sách thả xuống (điện thoại / máy tính bảng) */}
          <div className="lg:hidden">
            <label htmlFor="section-select" className="mb-1.5 block font-mono text-[10px] font-bold uppercase tracking-widest text-[var(--muted)]">
              Chuyên mục
            </label>
            <select
              id="section-select"
              value={sectionKey}
              onChange={(e) => selectSection(e.target.value)}
              className={`${input} h-11 font-semibold`}
            >
              {sections.map((s) => (
                <option key={s._id} value={s.key}>
                  {s.label} ({s.postingCount} bài){s.active ? "" : " — đang ẩn"}
                </option>
              ))}
            </select>
          </div>

          {/* ================= Đầu chuyên mục + bộ lọc dạng thẻ ================= */}
          <section className="border border-[var(--line)] border-t-4 border-t-ink bg-paper" aria-label="Chuyên mục đang chọn">
            <div className="flex flex-wrap items-start justify-between gap-4 p-4 sm:p-5">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-bold uppercase tracking-[0.2em] text-[var(--muted)]">Chuyên mục</p>
                <h2 className="mt-1 font-serif text-2xl font-black leading-tight sm:text-3xl">{cur?.label}</h2>
                {cur?.description && <p className="mt-1 text-sm text-[var(--muted)]">{cur.description}</p>}
                {cur && (
                  <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
                    <span className="bg-[var(--page)] px-1.5 py-0.5 font-mono text-[var(--ink)]">/danh-muc/{cur.key}</span>
                    <a
                      href={`/danh-muc/${cur.key}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:underline"
                    >
                      Xem trang <IconExternal className="h-3.5 w-3.5" />
                    </a>
                  </p>
                )}
              </div>
              {!adding && (
                <button type="button" onClick={openAdd} className={btnPrimary}>
                  <IconPlus className="h-4 w-4" /> Đăng bài mới
                </button>
              )}
            </div>

            {cur && !cur.active && (
              <p className="border-t border-amber-300 bg-amber-50 px-4 py-2.5 text-sm text-amber-900 sm:px-5">
                Chuyên mục đang ẩn khỏi menu, bài đăng vào đây chưa ai thấy.{" "}
                <Link href="/admin/sections" className="font-semibold underline underline-offset-2">
                  Bật lại
                </Link>
              </p>
            )}

            {/* Thẻ số liệu cũng là bộ lọc */}
            <div role="group" aria-label="Lọc theo trạng thái" className="grid grid-cols-2 border-t border-[var(--line)] sm:grid-cols-4">
              {cells.map((c, i) => {
                const on = filter === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setFilter(c.id)}
                    className={`flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors ${i % 2 === 1 ? "border-l border-[var(--line)]" : ""} ${i >= 2 ? "border-t border-[var(--line)] sm:border-t-0" : ""} ${i > 0 ? "sm:border-l sm:border-[var(--line)]" : ""} ${on ? "bg-ink text-paper" : "hover:bg-[var(--page)]"}`}
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold">
                      <i className={`h-2 w-2 shrink-0 ${c.dot}`} />
                      {c.label}
                    </span>
                    <b className="font-serif text-2xl font-black leading-none tabular-nums">{c.n}</b>
                  </button>
                );
              })}
            </div>
          </section>

          {/* ================= Đăng bài mới ================= */}
          {adding && (
            <section className="border border-[var(--line)] border-t-4 border-t-accent bg-paper px-4 py-5 sm:px-5" aria-label="Đăng bài mới">
              <p className="mb-5 font-serif text-lg font-black">Bài mới trong &ldquo;{cur?.label}&rdquo;</p>
              <PostingForm
                idPrefix="new"
                form={form}
                setForm={setForm}
                uploading={uploading}
                onFile={(f) => uploadFile(f, "create")}
                onSubmit={createPosting}
                onCancel={closeAdd}
                submitLabel="Đăng bài"
                busy={creating}
              />
            </section>
          )}

          {/* ================= Danh sách bài ================= */}
          <section className="border border-[var(--line)] bg-paper" aria-label="Bài đăng">
            <div className="flex flex-wrap items-center gap-3 border-b border-[var(--line)] px-4 py-3 sm:px-5">
              <div className="relative min-w-[12rem] flex-1 basis-60">
                <IconSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted)]" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Tìm bài theo tiêu đề…"
                  aria-label="Tìm bài theo tiêu đề"
                  className={`${input} h-10 pl-9`}
                />
              </div>
              <p className="text-xs text-[var(--muted)]">
                {filtered ? (
                  <>
                    <b className="text-[var(--ink)]">{visible.length}</b> / {counts.all} bài ·{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setFilter("all");
                      }}
                      className="font-semibold text-[var(--ink)] underline underline-offset-2"
                    >
                      Xóa bộ lọc
                    </button>
                  </>
                ) : (
                  <>
                    <b className="text-[var(--ink)]">{counts.all}</b> bài
                  </>
                )}
              </p>
            </div>

            {loading ? (
              <ul aria-busy className="divide-y divide-[var(--line)]">
                {[0, 1, 2].map((i) => (
                  <li key={i} className="flex gap-4 px-5 py-4">
                    <i className="h-11 w-11 shrink-0 animate-pulse bg-[var(--page)]" />
                    <div className="flex-1 space-y-2.5">
                      <i className="block h-4 w-2/3 animate-pulse bg-[var(--page)]" />
                      <i className="block h-3 w-1/3 animate-pulse bg-[var(--page)]" />
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <>
                <ul className="divide-y divide-[var(--line)]">
                  {paging.pageItems.map((p) => {
                    const isEditing = editingId === p._id;
                    const isBusy = busyId === p._id;
                    const expired = isExpired(p);

                    if (isEditing) {
                      return (
                        <li key={p._id} className="bg-[var(--page)]/50 px-4 py-5 sm:px-5">
                          <PostingForm
                            idPrefix="edit"
                            form={editForm}
                            setForm={setEditForm}
                            uploading={uploading}
                            onFile={(f) => uploadFile(f, "edit")}
                            onSubmit={() => saveEdit(p)}
                            onCancel={() => setEditingId(null)}
                            submitLabel="Lưu thay đổi"
                            busy={saving}
                          />
                        </li>
                      );
                    }

                    return (
                      <li
                        key={p._id}
                        className={`flex flex-wrap items-start gap-x-4 gap-y-3 border-l-[3px] px-4 py-4 transition-colors hover:bg-[var(--page)]/40 sm:px-5 ${p.pinned ? "border-l-accent" : "border-l-transparent"}`}
                      >
                        <FileBadge p={p} />

                        <div className={`min-w-0 flex-1 basis-64 ${!p.active || expired ? "opacity-65" : ""}`}>
                          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-semibold text-[var(--ink)]">{p.title}</span>
                            {p.pinned && (
                              <span className={`${chip} bg-ink text-paper`}>
                                <IconPin className="h-3 w-3" /> Ghim
                              </span>
                            )}
                            <StatusPill active={p.active} expired={expired} />
                          </p>
                          {p.content && <p className="mt-1 line-clamp-2 text-sm text-[var(--muted)]">{p.content}</p>}
                          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
                            <span className="inline-flex items-center gap-1.5">
                              <IconCalendar className="h-3.5 w-3.5" /> Đăng {vnDate(p.publishedAt)}
                            </span>
                            <span className={`inline-flex items-center gap-1.5 ${expired ? "font-semibold text-amber-800" : ""}`}>
                              <IconClock className="h-3.5 w-3.5" />
                              {p.expiresAt ? `${expired ? "Đã hết hạn" : "Hết hạn"} ${vnDate(p.expiresAt)}` : "Không hết hạn"}
                            </span>
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          <span className="mr-2 flex items-center">
                            <Switch
                              checked={p.active}
                              disabled={isBusy}
                              label={p.active ? `Ẩn bài "${p.title}"` : `Hiện bài "${p.title}"`}
                              onChange={(v) => patch(p._id, { active: v })}
                            />
                          </span>
                          <button
                            onClick={() => patch(p._id, { pinned: !p.pinned })}
                            disabled={isBusy}
                            aria-pressed={p.pinned}
                            aria-label={p.pinned ? `Bỏ ghim "${p.title}"` : `Ghim "${p.title}" lên đầu`}
                            title={p.pinned ? "Bỏ ghim" : "Ghim lên đầu danh sách"}
                            className={`flex h-9 w-9 items-center justify-center transition-colors ${
                              p.pinned ? "bg-ink text-paper" : "text-[var(--muted)] hover:bg-[var(--page)] hover:text-[var(--ink)]"
                            }`}
                          >
                            <IconPin className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => startEdit(p)}
                            disabled={isBusy}
                            aria-label={`Sửa "${p.title}"`}
                            title="Sửa bài"
                            className="flex h-9 w-9 items-center justify-center text-[var(--muted)] hover:bg-[var(--page)] hover:text-[var(--ink)]"
                          >
                            <IconPencil className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => remove(p)}
                            disabled={isBusy}
                            aria-label={`Xóa "${p.title}"`}
                            title="Xóa bài"
                            className="flex h-9 w-9 items-center justify-center text-[var(--muted)] hover:bg-red-50 hover:text-red-600"
                          >
                            {isBusy ? <IconSpinner className="h-4 w-4 animate-spin" /> : <IconTrash className="h-4 w-4" />}
                          </button>
                        </div>
                      </li>
                    );
                  })}

                  {counts.all === 0 && (
                    <li className="flex flex-col items-center px-6 py-12 text-center">
                      <IconDoc className="h-10 w-10 text-[var(--muted)]" />
                      <p className="mt-3 font-serif text-lg font-black">Chưa có bài nào trong &ldquo;{cur?.label}&rdquo;</p>
                      <p className="mt-1 text-sm text-[var(--muted)]">Đăng bài đầu tiên để hiện ở trang công khai của chuyên mục này.</p>
                      {!adding && (
                        <button type="button" onClick={openAdd} className={`${btnPrimary} mt-4`}>
                          <IconPlus className="h-4 w-4" /> Đăng bài mới
                        </button>
                      )}
                    </li>
                  )}
                  {counts.all > 0 && visible.length === 0 && (
                    <li className="px-6 py-10 text-center text-sm text-[var(--muted)]">
                      Không có bài nào khớp bộ lọc.{" "}
                      <button
                        type="button"
                        onClick={() => {
                          setQuery("");
                          setFilter("all");
                        }}
                        className="font-semibold text-[var(--ink)] underline underline-offset-2"
                      >
                        Xóa bộ lọc
                      </button>
                    </li>
                  )}
                </ul>
                <Pagination p={paging} />
              </>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}