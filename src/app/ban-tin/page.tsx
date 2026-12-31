"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { site } from "@/config/site";
import InfoBoards from "@/components/InfoBoards";
import { isBoard, boardIcon } from "@/lib/boards";
import BulletinIcon from "@/components/BulletinIcon";
import { useLocalSrc, loadLocalBlob, loadSavedPdf, savePdf, prefetchMedia, purgeLocalMedia, requestPersist, readSnap, writeSnap } from "@/lib/mediaCache";

type Block = { cardId: string; x: number; y: number; w: number; h: number };
type Category = {
  _id: string; key: string; label: string; description?: string; icon: string; columns: number;
  // Bố cục tùy chỉnh (kéo thả ở trang quản trị). Không có / "auto" = tự chia đều `columns` cột.
  layoutMode?: "auto" | "custom"; gridCols?: number; rowHeight?: number; fit?: "contain" | "cover"; blocks?: Block[];
};
type Att = { url: string; name?: string; caption?: string; type: "pdf" | "image" | "video" | "doc"; page?: number; pages?: number };
type Card = { _id: string; categoryKey: string; title: string; caption?: string; imageUrl?: string; linkUrl?: string; attachments?: Att[]; slideSeconds?: number; priority?: "normal" | "notice" | "urgent"; pinned?: boolean; expiresAt?: string | null };

/** Mức độ thông báo của thẻ; thẻ thường trả về null */
const prOf = (c: Card): "notice" | "urgent" | null => (c.priority === "urgent" || c.priority === "notice" ? c.priority : null);

/** Huy hiệu tròn nhỏ (chỉ có biểu tượng, không có chữ) đè lên mép khung: Khẩn = tam giác cảnh báo đỏ, Lưu ý = dấu "i" đen.
 *  Có aria-label cho trình đọc màn hình; người xem thấy khác biệt qua khung + biểu tượng, không chỉ qua màu. */
function PriorityBadge({ p }: { p: "notice" | "urgent" }) {
  const urgent = p === "urgent";
  return (
    <span role="img" aria-label={urgent ? "Thông báo khẩn" : "Thông báo cần lưu ý"} className={`bt-badge absolute -top-3.5 right-3 z-10 flex h-7 w-7 items-center justify-center text-white xl:h-9 xl:w-9 ${urgent ? "bg-accent" : "bg-ink"}`}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4 xl:h-5 xl:w-5" aria-hidden>
        {urgent ? <path d="M12 4 3 20h18L12 4zM12 10v4.5M12 17.2h.01" /> : <path d="M12 11v5.5M12 7.8h.01" />}
      </svg>
    </span>
  );
}

/** Ảnh bìa của card: ảnh chính, nếu không có thì lấy ảnh đầu tiên trong các tệp đính kèm */
/** Toàn bộ ảnh/tệp của card theo thứ tự (card cũ có ảnh chính riêng thì đưa lên đầu).
 *  Mỗi ảnh có mô tả riêng; mô tả chung của card cũ được coi là mô tả của ảnh đầu tiên. */
const mediaOf = (c: Card): Att[] => {
  const list = c.attachments || [];
  const all: Att[] = c.imageUrl && !list.some((a) => a.url === c.imageUrl) ? [{ url: c.imageUrl, name: "", type: "image" }, ...list] : list;
  return c.caption && all.length && !all[0].caption ? [{ ...all[0], caption: c.caption }, ...all.slice(1)] : all;
};
const coverOf = (c: Card) => mediaOf(c).find((a) => a.type === "image")?.url || "";
/** Những mục vẽ được ngay trong ô card: ảnh, video và PDF (Word/Excel không xem trước được nên không có ở đây) */
const slidesOf = (c: Card): Att[] => mediaOf(c).filter((m) => m.type !== "doc").slice(0, 12);
/** Link nhúng PDF vào trình xem có sẵn của trình duyệt.
 *  - Ô card (tile): bỏ thanh công cụ/thanh cuộn/ngăn trang nhỏ; "FitH" = vừa khít chiều ngang (đọc được chữ), "Fit" = thấy trọn cả trang.
 *  - Cửa sổ xem to: giữ thanh công cụ (thu phóng, tải, in), bỏ ngăn trang nhỏ bên trái cho rộng chỗ. */
const pdfTileSrc = (url: string, fit: "contain" | "cover") => `${url}#toolbar=0&navpanes=0&scrollbar=0&view=${fit === "cover" ? "FitH" : "Fit"}`;
const pdfViewSrc = (url: string) => `${url}#toolbar=1&navpanes=0&view=FitH`;

/* ------------------------------------------------------------------ */
/*  Đọc PDF bằng pdf.js: vẽ TỪNG TRANG thành ảnh                        */
/*  Trình xem PDF nhúng của trình duyệt chỉ cho ra trang 1 trong ô card; tự vẽ thì ô card lật qua mọi trang,   */
/*  cửa sổ xem to xếp các trang nối nhau để cuộn. Hai tệp pdf.js đặt ở public/pdfjs/ (nạp bằng thẻ script, không cần npm). */
/*  Thiếu tệp / lỗi → tự quay về trình xem PDF của trình duyệt như trước.                                       */
/* ------------------------------------------------------------------ */
type PdfPage = { src: string; w: number; h: number };
type PdfResult = { pages: PdfPage[]; total: number };
type PdfState = { status: "load" } | { status: "err" } | ({ status: "ok" } & PdfResult);
type PdfViewport = { width: number; height: number };
type PdfPageObj = { getViewport: (o: { scale: number }) => PdfViewport; render: (o: { canvasContext: CanvasRenderingContext2D; viewport: PdfViewport }) => { promise: Promise<void> }; cleanup?: () => void };
type PdfDoc = { numPages: number; getPage: (n: number) => Promise<PdfPageObj>; destroy?: () => void };
type PdfLib = { GlobalWorkerOptions: { workerSrc: string }; getDocument: (o: { url?: string; data?: Uint8Array; isEvalSupported?: boolean }) => { promise: Promise<PdfDoc> } };

const PDFJS_SRC = "/pdfjs/pdf.min.js";
const PDFJS_WORKER = "/pdfjs/pdf.worker.min.js";
const PDFJS_HINT = "Không chạy được pdf.js nên PDF chỉ hiện trang 1. Kiểm tra thư mục public/pdfjs/: pdf.min.js phải nặng 320.004 byte và pdf.worker.min.js 1.087.212 byte — sai kích thước nghĩa là tệp bị cắt/hỏng khi sao chép, hãy chép lại nguyên tệp (đừng mở ra copy-paste nội dung).";
const PDF_MAX_PAGES = 30; // vẽ tối đa bấy nhiêu trang đầu của mỗi PDF (các trang sau không hiển thị)
const PDF_RENDER_W = 1400; // bề ngang ảnh mỗi trang (px) — đủ nét cho cả cửa sổ xem to

let pdfLibP: Promise<PdfLib> | null = null;
const loadPdfLib = (): Promise<PdfLib> => {
  if (!pdfLibP) {
    pdfLibP = new Promise<PdfLib>((res, rej) => {
      const w = window as unknown as { pdfjsLib?: PdfLib };
      if (w.pdfjsLib) { w.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; return res(w.pdfjsLib); }
      const sc = document.createElement("script");
      sc.src = PDFJS_SRC;
      sc.async = true;
      sc.onload = () => {
        if (w.pdfjsLib) { w.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; res(w.pdfjsLib); }
        else { pdfLibP = null; rej(new Error("pdf.js không khởi tạo được")); }
      };
      sc.onerror = () => { pdfLibP = null; rej(new Error("Không nạp được /pdfjs/pdf.min.js")); };
      document.head.appendChild(sc);
    });
  }
  return pdfLibP;
};

const pdfCache = new Map<string, Promise<PdfResult>>(); // mỗi PDF chỉ vẽ một lần cho cả phiên
const pdfDone = new Map<string, PdfResult>(); // bản đã vẽ xong, để lần hiện sau có ngay không nhấp nháy
const renderPdf = (url: string): Promise<PdfResult> => {
  let p = pdfCache.get(url);
  if (!p) {
    p = (async () => {
      // 1) Đã vẽ và lưu trên TV từ lần trước: dùng luôn, khỏi tải PDF và khỏi vẽ lại
      const saved = await loadSavedPdf(url);
      if (saved) {
        const r: PdfResult = { pages: saved.pages.map((pg) => ({ src: URL.createObjectURL(pg.blob), w: pg.w, h: pg.h })), total: saved.total };
        pdfDone.set(url, r);
        return r;
      }
      const lib = await loadPdfLib();
      // 2) Có sẵn tệp PDF đã tải ngầm vào TV thì đọc từ máy, chưa có thì tải qua mạng
      const local = await loadLocalBlob(url);
      const src = local ? { data: new Uint8Array(await local.arrayBuffer()) } : { url };
      // isEvalSupported: false — chặn lỗ hổng CVE-2024-4367 (PDF độc hại chạy được JavaScript). KHÔNG bỏ dòng này khi còn dùng pdf.js < 4.2.67.
      const doc = await lib.getDocument({ ...src, isEvalSupported: false }).promise;
      const pages: PdfPage[] = [];
      const blobs: { blob: Blob; w: number; h: number }[] = [];
      const n = Math.min(doc.numPages, PDF_MAX_PAGES);
      for (let k = 1; k <= n; k++) {
        const page = await doc.getPage(k);
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: Math.min(3, PDF_RENDER_W / base.width) });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(vp.width);
        canvas.height = Math.ceil(vp.height);
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Không tạo được canvas");
        ctx.fillStyle = "#fff"; // PDF trong suốt thì nền trắng, tránh ra ảnh đen
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp }).promise;
        const blob = await new Promise<Blob>((r, j) => canvas.toBlob((b) => (b ? r(b) : j(new Error("toBlob"))), "image/jpeg", 0.85));
        pages.push({ src: URL.createObjectURL(blob), w: canvas.width, h: canvas.height });
        blobs.push({ blob, w: canvas.width, h: canvas.height });
        page.cleanup?.();
        canvas.width = canvas.height = 0; // giải phóng bộ nhớ canvas
      }
      doc.destroy?.();
      const r = { pages, total: doc.numPages };
      pdfDone.set(url, r);
      savePdf(url, { total: doc.numPages, pages: blobs }); // lưu các trang đã vẽ vào TV: lần mở sau khỏi tải và khỏi vẽ lại
      return r;
    })();
    p.catch((e) => { // lỗi thì lần sau cho thử lại, và ghi rõ lý do vào console (F12) để dễ tìm nguyên nhân
      pdfCache.delete(url);
      console.warn(`[Bản tin] Không vẽ được PDF ${url}: ${e instanceof Error ? e.message : String(e)}. ${PDFJS_HINT}`);
    });
    pdfCache.set(url, p);
  }
  return p;
};

/** 1 PDF → danh sách trang đã vẽ (cho cửa sổ xem to) */
function usePdfPages(url: string): PdfState {
  const [st, setSt] = useState<PdfState>(() => { const d = pdfDone.get(url); return d ? { status: "ok", ...d } : { status: "load" }; });
  useEffect(() => {
    let dead = false;
    const d = pdfDone.get(url);
    if (d) { setSt({ status: "ok", ...d }); return; }
    setSt({ status: "load" });
    renderPdf(url).then((r) => !dead && setSt({ status: "ok", ...r })).catch(() => !dead && setSt({ status: "err" }));
    return () => { dead = true; };
  }, [url]);
  return st;
}

/** Các mục của ô card, trong đó mỗi PDF được thay bằng các trang của nó (tối đa `perPdf` trang) dưới dạng ảnh.
 *  Đang vẽ thì chưa có gì để hiện; vẽ lỗi thì giữ nguyên PDF để quay về trình xem nhúng. */
function useExpandedSlides(slides: Att[], perPdf: number): Att[] {
  const [map, setMap] = useState<Record<string, PdfState>>({});
  const key = slides.filter((s) => s.type === "pdf").map((s) => s.url).join("\n");
  useEffect(() => {
    let dead = false;
    for (const u of key ? key.split("\n") : []) {
      const d = pdfDone.get(u);
      if (d) { setMap((m) => (m[u]?.status === "ok" ? m : { ...m, [u]: { status: "ok", ...d } })); continue; }
      renderPdf(u).then((r) => !dead && setMap((m) => ({ ...m, [u]: { status: "ok", ...r } }))).catch(() => !dead && setMap((m) => ({ ...m, [u]: { status: "err" } })));
    }
    return () => { dead = true; };
  }, [key]);
  const out: Att[] = [];
  for (const s of slides) {
    if (s.type !== "pdf") { out.push(s); continue; }
    const d = pdfDone.get(s.url);
    const st: PdfState | undefined = d ? { status: "ok", ...d } : map[s.url];
    if (st?.status === "ok") st.pages.slice(0, perPdf).forEach((pg, k) => out.push({ url: pg.src, name: s.name, caption: s.caption, type: "image", page: k + 1, pages: st.total }));
    else if (st?.status === "err") out.push(s);
  }
  return out;
}

const PDF_DWELL_MS = 12_000; // mỗi lượt (1 hoặc 2 trang) hiện bấy lâu rồi tự sang lượt kế, hết thì quay lại đầu
const PDF_HOLD_MS = 30_000; // có người bấm phím/nút lật trang thì tạm dừng tự lật bấy lâu

/** Đọc PDF trong cửa sổ xem to — VỪA KHÍT KHUNG HÌNH, không cuộn (TV không có chuột để kéo):
 *  mỗi lượt hiện trọn 1 trang, hoặc 2 trang cạnh nhau khi màn hình ngang đủ rộng; nhiều trang thì tự lật.
 *  Lật tay: phím ↑/↓ hoặc PageUp/PageDown, hoặc hai nút ‹ › ở dưới. */
function PdfReader({ url, name }: { url: string; name: string }) {
  const st = usePdfPages(url);
  const boxRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(0); // thời điểm người xem thao tác lần cuối

  const pages = st.status === "ok" ? st.pages : [];
  const total = st.status === "ok" ? st.total : 0;
  const ready = st.status === "ok";

  // đo khung chứa để biết xếp 1 hay 2 trang
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const read = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ready]);

  const pr = pages[0] ? pages[0].w / pages[0].h : 0.707; // tỉ lệ rộng/cao của trang (A4 dọc ≈ 0.707)
  // 2 trang cạnh nhau khi không làm trang nhỏ đi đáng kể (màn hình ngang: chiều cao mới là giới hạn)
  const per = (() => {
    if (pages.length < 2 || !box.w || !box.h) return 1;
    const one = Math.min(box.h, box.w / pr);
    const two = Math.min(box.h, box.w / 2 / pr);
    return two >= one * 0.9 ? 2 : 1;
  })();
  const spreads = Math.max(1, Math.ceil(pages.length / per));
  const cur = Math.min(at, spreads - 1);

  const turn = useCallback((d: number) => { setHeld(Date.now()); setAt((a) => (Math.min(a, spreads - 1) + d + spreads) % spreads); }, [spreads]);

  useEffect(() => {
    if (spreads < 2) return;
    const t = setInterval(() => {
      if (Date.now() - held < PDF_HOLD_MS) return;
      setAt((a) => (Math.min(a, spreads - 1) + 1) % spreads);
    }, PDF_DWELL_MS);
    return () => clearInterval(t);
  }, [spreads, held]);

  useEffect(() => {
    if (spreads < 2) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowDown" || e.key === "PageDown") { e.preventDefault(); turn(1); }
      else if (e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); turn(-1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [spreads, turn]);

  if (st.status === "err") return <iframe src={pdfViewSrc(url)} title={name} className="h-full w-full border-0 bg-white" />; // dự phòng
  if (st.status === "load") return <div className="flex h-full w-full items-center justify-center font-mono text-sm uppercase tracking-widest text-neutral-500">Đang mở PDF…</div>;

  const first = cur * per;
  const shown = pages.slice(first, first + per);
  const last = first + shown.length;
  const label = per === 2 && shown.length === 2 ? `Trang ${first + 1}–${last} / ${total}` : `Trang ${first + 1} / ${total}`;
  return (
    <div ref={boxRef} className="relative flex h-full w-full items-center justify-center gap-3 bg-neutral-300 p-2 sm:p-3">
      {shown.map((pg, k) => (
        <div key={`${url}-${first + k}`} className="bt-fade flex h-full min-w-0 flex-1 items-center justify-center">
          {/* không đặt width/height cho ảnh để giữ đúng tỉ lệ khi co theo khung (max-h/max-w) */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={pg.src} alt={`${name} — trang ${first + k + 1}`} className="max-h-full max-w-full border border-neutral-400 bg-white object-contain shadow-md" />
        </div>
      ))}
      {total > 1 && (
        <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 bg-ink/85 px-1 py-1 text-paper shadow">
          {spreads > 1 && <button type="button" onClick={() => turn(-1)} aria-label="Trang trước" className="flex h-7 w-7 items-center justify-center hover:bg-paper hover:text-ink"><IconChevron left className="h-4 w-4" /></button>}
          <span className="px-2 font-mono text-[11px] font-bold uppercase tracking-widest">{label}{total > pages.length ? ` · chỉ hiện ${pages.length} trang đầu` : ""}</span>
          {spreads > 1 && <button type="button" onClick={() => turn(1)} aria-label="Trang sau" className="flex h-7 w-7 items-center justify-center hover:bg-paper hover:text-ink"><IconChevron className="h-4 w-4" /></button>}
        </div>
      )}
    </div>
  );
}

/** Cỡ cửa sổ khi bấm phóng to 1 card: bề ngang tối đa + chiều cao. Muốn to/nhỏ hơn thì đổi 2 giá trị này
 *  (VD to hơn: "h-[92vh] max-w-6xl"; nhỏ hơn: "h-[75vh] max-w-3xl"). */
const MODAL_BOX = "h-[94vh] max-w-[96vw]"; // cửa sổ xem to gần kín màn hình để PDF/ảnh hiện trọn, không phải cuộn

/** Chiều cao CHUNG của khối logo (đầu sidebar) và thanh tiêu đề (header): hai bên cùng cao nên logo và chữ tiêu đề luôn cùng một đường giữa.
 *  Không còn đường kẻ ngăn cách nên thanh này gọn hơn trước, nhường chỗ cho nội dung. Đổi một chỗ này là cả hai đổi theo. */
const BAR_H = "h-14 sm:h-16";
const LOGO_H = "h-9 sm:h-11";

/** Ảnh / video: dùng bản đã lưu sẵn trên TV nếu có (xem lib/mediaCache.ts), chưa có thì tải từ mạng. */
function LocalImg({ src, alt, className }: { src: string; alt: string; className?: string }) {
  const s = useLocalSrc(src);
  // eslint-disable-next-line @next/next/no-img-element
  return s ? <img src={s} alt={alt} className={className} /> : null;
}
function LocalVideo({ src, className }: { src: string; className?: string }) {
  const s = useLocalSrc(src);
  return s ? <video src={s} controls autoPlay playsInline preload="auto" className={className} /> : null;
}

/** Video trong ô card: tự phát (tắt tiếng, bắt buộc để trình duyệt cho tự chạy), phát hết thì sang mục kế. Card chỉ có 1 video thì phát lặp lại.
 *  Mạng yếu hoặc tệp hỏng: 20 giây không thấy chạy thêm là bỏ qua sang mục kế, để TV không đứng hình mãi một chỗ. */
function TileVideo({ url, fit, loop, onDone, bg = "bg-white" }: { url: string; fit: "contain" | "cover"; loop: boolean; onDone: () => void; bg?: string }) {
  const src = useLocalSrc(url);
  const ref = useRef<HTMLVideoElement>(null);
  const beat = useRef(Date.now());
  const [bad, setBad] = useState(false);
  useEffect(() => { beat.current = Date.now(); }, [src]);
  useEffect(() => {
    if (loop) return;
    const t = setInterval(() => { if (Date.now() - beat.current > 20_000) onDone(); }, 4_000);
    return () => clearInterval(t);
  }, [loop, onDone]);
  useEffect(() => {
    if (!bad || loop) return;
    const t = setTimeout(onDone, 1_500);
    return () => clearTimeout(t);
  }, [bad, loop, onDone]);
  useEffect(() => {
    const v = ref.current;
    if (v) { v.muted = true; v.play().catch(() => {}); }
  }, [src]);
  if (bad) return <div className="absolute inset-0 flex items-center justify-center bg-white p-4 text-center font-mono text-xs uppercase tracking-widest text-neutral-500">Không phát được video</div>;
  if (!src) return null;
  return (
    <video
      ref={ref}
      src={src}
      muted
      autoPlay
      playsInline
      preload="auto"
      loop={loop}
      onPlaying={() => { beat.current = Date.now(); }}
      onTimeUpdate={() => { beat.current = Date.now(); }}
      onEnded={loop ? undefined : onDone}
      onError={() => setBad(true)}
      className={`bt-fade absolute inset-0 h-full w-full ${bg} ${fit === "cover" ? "object-cover" : "object-contain"}`}
    />
  );
}

/** Trong ô card: mỗi lúc hiện 1 ảnh (hoặc 1 trang PDF / 1 video) kèm mô tả riêng, mờ dần sang mục kế tiếp; chấm báo đang ở mục thứ mấy.
 *  Ảnh và trang PDF nằm yên `ms` giây (admin đặt theo từng card); video thì phát hết mới chuyển. */
const TILE_PDF_PAGES = 8; // mỗi PDF lật tối đa bấy nhiêu trang đầu trong ô card (xem đủ thì mở cửa sổ to)
function TileSlides({ imgs, title, fit, ms, extra }: { imgs: Att[]; title: string; fit: "contain" | "cover"; ms: number; extra?: string }) {
  const list = useExpandedSlides(imgs, TILE_PDF_PAGES);
  const n = list.length;
  const [idx, setIdx] = useState(0);
  const i = Math.min(idx, Math.max(0, n - 1));
  const cur = list[i];
  const isVideo = cur?.type === "video";
  const next = useCallback(() => setIdx((x) => (n > 0 ? (Math.min(x, n - 1) + 1) % n : 0)), [n]);
  useEffect(() => {
    if (n < 2 || isVideo) return;
    const t = setTimeout(next, ms);
    return () => clearTimeout(t);
  }, [i, n, ms, isVideo, next]);

  // Nhãn ở góc trên chỉ hiện ~3,5 giây mỗi khi chuyển sang mục mới rồi mờ đi cho khỏi che nội dung (TV không có chuột);
  // card chỉ có 1 mục thì nhắc lại mỗi 25 giây. Rê chuột vào card (hoặc Tab tới) thì hiện lại ngay.
  const [info, setInfo] = useState(true);
  useEffect(() => {
    let hide: ReturnType<typeof setTimeout>;
    const flash = () => { setInfo(true); clearTimeout(hide); hide = setTimeout(() => setInfo(false), 3500); };
    flash();
    const again = n < 2 ? setInterval(flash, 25000) : undefined;
    return () => { clearTimeout(hide); if (again) clearInterval(again); };
  }, [i, n]);

  if (n === 0) return <div className="flex h-full items-center justify-center font-mono text-xs uppercase tracking-widest text-neutral-500">Đang mở PDF…</div>;
  const caption = cur?.caption;
  const hasInfo = !!caption || isVideo || !!extra || !!(cur?.pages && cur.pages > 1);
  const chip = "bg-ink px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wide text-paper lg:text-[11px]";
  return (
    <>
      <div className="absolute inset-0 overflow-hidden">
      {list.map((m, k) => {
        if (m.type === "video") return k === i ? <TileVideo key={`${m.url}-${k}`} url={m.url} fit={fit} loop={n < 2} onDone={next} /> : null; // chỉ dựng video đang phát, tiết kiệm bộ nhớ cho TV yếu
        if (m.type === "pdf") {
          // Dự phòng khi không vẽ được PDF: nhúng trình xem của trình duyệt (chỉ thấy trang 1). pointer-events-none để bấm xuyên qua.
          return k === i ? (
            <div key={`${m.url}-${k}`} className="bt-fade absolute inset-0 bg-white">
              <iframe src={pdfTileSrc(m.url, fit)} title={attName(m)} tabIndex={-1} aria-hidden loading="lazy" className="pointer-events-none h-full w-full border-0 bg-white" />
            </div>
          ) : null;
        }
        return (
          <LocalImg key={`${m.url}-${k}`} src={m.url} alt={k === 0 ? title : m.caption || ""}
            className={`absolute inset-0 h-full w-full transition-[opacity,transform,scale] duration-1000 ease-out ${fit === "cover" ? (m.pages ? "object-cover object-top" : "object-cover") : "object-contain"} ${k === i ? "scale-100 opacity-100" : "scale-[1.03] opacity-0"}`} />
        );
      })}
      </div>
      {/* Lớp thông tin: nhãn 2 góc trên mờ đi sau vài giây (rê chuột thì hiện lại); mô tả ở dưới luôn hiện */}
      {hasInfo && (
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between">
          <div className={`flex items-start justify-between gap-2 p-2 transition-opacity duration-500 group-hover:opacity-100 group-focus-visible:opacity-100 ${info ? "opacity-100" : "opacity-0"}`}>
            <span className="flex gap-1">
              {isVideo && <span className={chip}>▶ Video</span>}
              {extra && <span className={chip}>{extra}</span>}
            </span>
            {cur?.pages && cur.pages > 1 && <span className="rounded-full bg-black/35 px-2.5 py-0.5 font-mono text-[10px] font-bold text-white lg:text-[11px]">Trang {cur.page}/{cur.pages}</span>}
          </div>
          {/* Mô tả: không khung, chỉ một lớp tối chuyển dần ở đáy để vẫn thấy trọn ảnh mà chữ trắng vẫn rõ */}
          {caption && (
            <div key={i} className={`bt-rise bg-gradient-to-t from-black/80 via-black/45 to-transparent px-3 pt-8 text-white lg:px-4 ${list.length > 1 ? "pb-6" : "pb-2"}`}>
              <p className="line-clamp-2 h-[3em] w-full break-words text-sm font-semibold leading-[1.5] [text-shadow:0_1px_3px_rgba(0,0,0,0.9)] lg:text-[15px]">{caption}</p>
            </div>
          )}
        </div>
      )}
      {/* Chấm vị trí: mục đang xem là vạch dài màu mực, mục khác là ô nhỏ xám (cùng kiểu với nút chuyển trang); nền giấy để thấy rõ trên ảnh tối lẫn PDF */}
      {list.length > 1 && (
        <div className="pointer-events-none absolute inset-x-0 bottom-1 flex justify-center" aria-hidden>
          <div className="flex items-center gap-1.5 border border-neutral-300 bg-paper/90 px-2 py-1">
            {list.map((_, k) => (
              <span key={k} className={`h-1.5 transition-all duration-500 ${k === i ? "w-5 bg-ink" : "w-1.5 bg-neutral-400"}`} />
            ))}
          </div>
        </div>
      )}
    </>
  );
}

/** Cửa sổ xem to: hiện từng ảnh/tệp một, KHÔNG tự chuyển — người xem bấm ‹ › / chấm / phím ← →. Mô tả riêng của từng ảnh nằm ngay dưới ảnh.
 *  Vùng xem giãn hết chiều cao còn lại của cửa sổ (flex-1) nên PDF/ảnh luôn to nhất có thể. */
function MediaViewer({ items, title }: { items: Att[]; title: string }) {
  const n = items.length;
  const [idx, setI] = useState(0);
  const i = Math.min(idx, Math.max(0, n - 1));
  const go = useCallback((d: number) => setI((x) => (x + d + n) % n), [n]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go]);
  if (!n) return null;
  const a = items[i];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-[50vh] flex-1 bg-[var(--page)]">
        <div key={i} className="bt-fade absolute inset-0 flex items-center justify-center">
          {a.type === "image" && <LocalImg src={a.url} alt={i === 0 ? title : attName(a)} className="h-full w-full object-contain" />}
          {a.type === "video" && <LocalVideo key={a.url} src={a.url} className="h-full w-full bg-black object-contain" />}
          {a.type === "pdf" && <PdfReader key={a.url} url={a.url} name={attName(a)} />}
          {a.type === "doc" && (
            <a href={a.url} download className="flex items-center gap-3 border border-ink bg-paper p-4 hover:bg-neutral-100">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center bg-ink font-mono text-xs font-bold text-paper">{(a.url.split(".").pop() || "DOC").slice(0, 4).toUpperCase()}</span>
              <span className="min-w-0 max-w-xs truncate font-semibold">{attName(a)}</span>
              <span className="shrink-0 text-sm underline">Tải về</span>
            </a>
          )}
        </div>
        {n > 1 && (
          <>
            <button type="button" onClick={() => go(-1)} aria-label="Ảnh trước" className="absolute left-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center border border-ink bg-paper/90 hover:bg-ink hover:text-paper"><IconChevron left className="h-5 w-5" /></button>
            <button type="button" onClick={() => go(1)} aria-label="Ảnh sau" className="absolute right-2 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center border border-ink bg-paper/90 hover:bg-ink hover:text-paper"><IconChevron className="h-5 w-5" /></button>
          </>
        )}
      </div>
      {a.caption && <p className="max-h-[22vh] shrink-0 overflow-y-auto whitespace-pre-line border-t border-neutral-300 px-4 py-3 text-base leading-relaxed sm:text-lg">{a.caption}</p>}
      {/* Thanh chọn mục chỉ có khi một card có nhiều tệp. Màn hình TV không có chuột nên đã bỏ nút "Mở / Tải". */}
      {n > 1 && (
        <div className="flex shrink-0 items-center gap-3 border-t border-neutral-300 px-4 py-2">
          <span className="shrink-0 font-mono text-xs tracking-widest text-neutral-600">{i + 1}/{n}</span>
          <div className="flex flex-1 flex-wrap items-center justify-center gap-2" role="group" aria-label="Chọn ảnh">
            {items.map((_, k) => (
              <button key={k} type="button" onClick={() => setI(k)} aria-label={`Mục ${k + 1}`} aria-current={k === i ? "true" : undefined} className={`relative h-2.5 transition-all duration-300 before:absolute before:-inset-x-1 before:-inset-y-3 before:content-[''] ${k === i ? "w-7 bg-ink" : "w-2.5 bg-neutral-400 hover:bg-neutral-600"}`} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
/** Tệp Word/Excel không xem trực tiếp được trên trình duyệt: hiện thẻ tải về */
const attName = (a: Att) => a.name || decodeURIComponent(a.url.split("/").pop() || "Tệp đính kèm");

const DOW = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const REFRESH_MS = 60_000;
const SNAP_KEY = "bt-snapshot"; // bản chụp dữ liệu bản tin lần cuối (localStorage): mở trang là có nội dung ngay, không chờ mạng
const FETCH_TIMEOUT_MS = 20_000; // mạng treo quá lâu thì bỏ lượt này, một phút sau tự thử lại
const pad = (n: number) => String(n).padStart(2, "0");

function IconChevron({ left, className }: { left?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2} className={className}>
      <path d={left ? "m12 4-6 6 6 6" : "m8 4 6 6-6 6"} strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
/** Vòng đếm ngược chuyển tab: mực cạn dần, đổi tab thì đầy lại (key = tab đang xem). */
type Ring = { id: string; ms: number };
function RingDeg({ ring, className, style }: { ring: Ring; className?: string; style?: React.CSSProperties }) {
  return (
    <svg key={ring.id} viewBox="0 0 24 24" className={`-rotate-90 ${className || ""}`} style={style} role="img" aria-label="Thời gian còn lại trước khi chuyển tab">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3.4" className="text-neutral-300" />
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" pathLength={100} className="bt-ring text-ink" style={{ animationDuration: `${ring.ms}ms` }} />
    </svg>
  );
}

/* ---------- Thời tiết (đầu trang) ---------- */
type Wx = {
  label: string;
  now: { temp: number; feels: number; humidity: number; wind: number; code: number; isDay: boolean };
  days: { date: string; code: number; max: number; min: number; rain: number }[];
};
type WxKind = "sun" | "moon" | "partly" | "cloud" | "fog" | "drizzle" | "rain" | "storm";

/** Mã thời tiết WMO (Open-Meteo) → loại biểu tượng + mô tả tiếng Việt */
function wxInfo(code: number, isDay = true): { kind: WxKind; text: string } {
  if (code === 0) return { kind: isDay ? "sun" : "moon", text: "Trời quang" };
  if (code === 1) return { kind: isDay ? "sun" : "moon", text: "Ít mây" };
  if (code === 2) return { kind: "partly", text: "Có mây" };
  if (code === 3) return { kind: "cloud", text: "Nhiều mây" };
  if (code === 45 || code === 48) return { kind: "fog", text: "Sương mù" };
  if (code >= 51 && code <= 57) return { kind: "drizzle", text: "Mưa phùn" };
  if (code === 61 || code === 80) return { kind: "rain", text: "Mưa nhỏ" };
  if (code === 63 || code === 81 || code === 66 || code === 67) return { kind: "rain", text: "Mưa vừa" };
  if (code === 65 || code === 82) return { kind: "rain", text: "Mưa to" };
  if (code >= 71 && code <= 77) return { kind: "rain", text: "Mưa lạnh" };
  if (code === 85 || code === 86) return { kind: "rain", text: "Mưa rào" };
  if (code >= 95) return { kind: "storm", text: "Mưa dông" };
  return { kind: "cloud", text: "Nhiều mây" };
}

function WxIcon({ kind, className }: { kind: WxKind; className?: string }) {
  const CLOUD = "M18 10h-1.26A8 8 0 1 0 9 20h9a5 5 0 0 0 0-10z";
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {kind === "sun" && (<><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" /></>)}
      {kind === "moon" && <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />}
      {kind === "partly" && (<><circle cx="8.5" cy="8.5" r="3" /><path d="M8.5 2v1.2M2.3 8.5h1.2M3.9 3.9l.9.9M13.1 3.9l-.9.9" /><g transform="translate(6.5 7.5) scale(.72)"><path d={CLOUD} /></g></>)}
      {kind === "cloud" && <path d={CLOUD} />}
      {kind === "fog" && <path d="M3 8h18M5 12h14M3 16h18M7 20h10" />}
      {kind === "drizzle" && <path d="M8 19v2M8 13v2M16 19v2M16 13v2M12 21v2M12 15v2M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 14.9" />}
      {kind === "rain" && <path d="M16 13v8M8 13v8M12 15v8M20 16.58A5 5 0 0 0 18 7h-1.26A8 8 0 1 0 4 15.25" />}
      {kind === "storm" && <path d="M19 16.9A5 5 0 0 0 18 7h-1.26a8 8 0 1 0-11.62 9M13 11l-4 6h6l-4 6" />}
    </svg>
  );
}

const WX_REFRESH_MS = 10 * 60_000;
/** Dự báo thời tiết từ /api/weather, tự cập nhật mỗi 10 phút. Lỗi / mất mạng thì giữ số liệu cũ (hoặc không hiện gì). */
function useWeather() {
  const [wx, setWx] = useState<Wx | null>(null);
  useEffect(() => {
    let dead = false;
    const load = () =>
      fetch("/api/weather", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d) => !dead && d?.now && Array.isArray(d.days) && setWx(d))
        .catch(() => {});
    load();
    const t = setInterval(load, WX_REFRESH_MS);
    return () => { dead = true; clearInterval(t); };
  }, []);
  return wx;
}

const DOW_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** Khối thời tiết trên thanh tiêu đề: hiện tại + hôm nay (cao/thấp, khả năng mưa) + 2 ngày tới (màn hình lớn).
 *  `compact` = true khi menu danh mục đang thu gọn: bỏ dự báo 2 ngày tới (nhường chỗ cho nhãn "đang xem danh mục nào", xem CurrentCategory)
 *  và chỉ hiện khối chi tiết cao/thấp·mưa·gió khi màn hình rộng ≥1700px, để đầu trang đủ chỗ cho tên đơn vị + tên danh mục. */
function WeatherBadge({ wx, ring, compact = false }: { wx: Wx; ring: Ring | null; compact?: boolean }) {
  const cur = wxInfo(wx.now.code, wx.now.isDay);
  const today = wx.days[0];
  const next = wx.days.slice(1, 3);
  return (
    <div className="hidden shrink-0 items-center gap-4 border-l border-neutral-300 pl-4 md:flex" title={`${wx.label}: ${cur.text}, cảm giác như ${wx.now.feels}°C, độ ẩm ${wx.now.humidity}%, gió ${wx.now.wind} km/h`}>
      <div className="flex items-center gap-2.5">
        <WxIcon kind={cur.kind} className="h-9 w-9 sm:h-11 sm:w-11" />
        <div className="leading-tight">
          <p className="font-mono text-xl font-light tabular-nums sm:text-[28px]">{wx.now.temp}
            {/* Dấu ° chính là vòng đếm ngược chuyển tab (nhỏ bằng dấu độ nên không gây chú ý); không tự chuyển tab thì vẫn là dấu ° bình thường */}
            {ring ? (
              <span className="inline-block w-[0.6em] text-center">
                <RingDeg ring={ring} className="inline-block" style={{ width: "0.36em", height: "0.36em", verticalAlign: "0.4em" }} />
              </span>
            ) : "°"}
            C
          </p>
          <p className="text-xs text-neutral-700 sm:text-sm">{cur.text}</p>
        </div>
      </div>
      {today && (
        <div className={`hidden font-mono text-[11px] uppercase leading-snug tracking-wide text-neutral-700 xl:text-xs ${compact ? "min-[1700px]:block" : "lg:block"}`}>
          <p>↑ {today.max}° · ↓ {today.min}°</p>
          <p>Mưa {today.rain}% · Ẩm {wx.now.humidity}%</p>
          <p>Gió {wx.now.wind} km/h</p>
        </div>
      )}
      {!compact && next.length > 0 && (
        <ul className="hidden items-center gap-3 border-l border-neutral-300 pl-4 2xl:flex" aria-label="Dự báo 2 ngày tới">
          {next.map((d) => {
            const i = wxInfo(d.code);
            return (
              <li key={d.date} className="flex flex-col items-center gap-0.5 font-mono text-[11px] leading-tight text-neutral-700" title={`${i.text} · mưa ${d.rain}%`}>
                <span className="font-bold uppercase">{DOW_SHORT[new Date(`${d.date}T00:00:00`).getDay()]}</span>
                <WxIcon kind={i.kind} className="h-6 w-6" />
                <span>{d.max}° / {d.min}°</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** Menu danh mục đang thu gọn thì người xem không còn thấy mình đang ở mục nào: nhãn này hiện ngay trên đầu trang
 *  (icon + tên danh mục + thứ tự trong vòng quay). Đổi mục thì mờ dần sang nhãn mới. */
function CurrentCategory({ cat, index, total }: { cat: Category; index: number; total: number }) {
  return (
    <div key={cat.key} className="bt-fade hidden min-w-0 max-w-[26rem] shrink items-center gap-3 border-l border-neutral-300 pl-4 sm:flex" aria-live="polite">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-ink text-paper"><BulletinIcon name={boardIcon(cat.key, cat.icon)} className="h-5 w-5" /></span>
      <div className="min-w-0 leading-tight">
        <p className="font-mono text-[10px] uppercase tracking-widest text-neutral-500">Đang xem{total > 1 ? ` · ${index + 1}/${total}` : ""}</p>
        <p className="line-clamp-2 break-words font-serif text-base font-black leading-tight sm:text-lg" title={cat.label}>{cat.label}</p>
      </div>
    </div>
  );
}

/* ---------- Màn hình TV: tên, danh sách tab, tự chuyển tab (cấu hình ở Admin → Màn hình TV) ---------- */
type ScreenTab = { categoryKey: string; seconds: number };
type Slide = { url: string; type: "image" | "video"; seconds: number };
type ScreenCfg = { name: string; mode: "manual" | "auto"; tabs: ScreenTab[]; slideMode: "off" | "mix" | "only"; slideFit: "contain" | "cover"; slides: Slide[] };
const DEVICE_KEY = "bt-device";
const SCREEN_SNAP_KEY = "bt-screen-cfg";
const SCREEN_BEAT_MS = 15_000; // TV báo "đang mở" và lấy lại cấu hình mỗi 15 giây
const DEFAULT_TAB_SECONDS = 30; // chế độ tự chuyển mà chưa đặt số giây cho tab nào
const IDENT_SHOW_MS = 8_000;

const cleanId = (v: string) => v.toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^[^a-z0-9]+/, "").slice(0, 60);
/** Mã của TV này: lấy từ ?tv=... (và nhớ lại), nếu không có thì dùng mã đã nhớ trong trình duyệt, chưa có thì tự sinh. */
function getDeviceId(): string {
  const fresh = () => `tv-${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
  try {
    const q = cleanId(new URLSearchParams(window.location.search).get("tv") || "");
    if (q.length >= 3) { localStorage.setItem(DEVICE_KEY, q); return q; }
    let id = localStorage.getItem(DEVICE_KEY) || "";
    if (!/^[a-z0-9][a-z0-9_-]{2,59}$/.test(id)) { id = fresh(); localStorage.setItem(DEVICE_KEY, id); }
    return id;
  } catch {
    return fresh(); // trình duyệt chặn localStorage: mã chỉ sống trong lần mở này
  }
}

/** Báo "đang mở" định kỳ và nhận cấu hình riêng của TV này. `screen` chỉ đổi khi cấu hình thật sự đổi (để bộ đếm giờ tự chuyển tab không bị reset mỗi lần báo).
 *  `flash` = tên cần hiện to tạm thời khi quản trị bấm "Nhận diện". */
function useScreen() {
  const [screen, setScreen] = useState<ScreenCfg | null>(null);
  const [flash, setFlash] = useState<{ name: string; id: string } | null>(null);
  useEffect(() => {
    const id = getDeviceId();
    let dead = false;
    let sig = "";
    let lastIdent = 0;
    let hideT: ReturnType<typeof setTimeout> | undefined;
    // Mở trang là áp dụng ngay cấu hình lần trước (tên, danh sách tab, tự chuyển) — mạng yếu hoặc rớt cũng không bị lệch
    const snap = readSnap<ScreenCfg>(SCREEN_SNAP_KEY);
    if (snap && Array.isArray(snap.tabs)) { const c = { ...snap, slideMode: snap.slideMode || "off", slideFit: snap.slideFit || "contain", slides: Array.isArray(snap.slides) ? snap.slides : [] }; sig = JSON.stringify(c); setScreen(c); }
    const beat = () =>
      fetch("/api/bulletin/screen", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ deviceId: id, info: `${window.innerWidth}x${window.innerHeight}` }),
      })
        .then((r) => (r.ok ? r.json() : Promise.reject()))
        .then((d) => {
          if (dead || !d || !Array.isArray(d.tabs)) return;
          const cfg: ScreenCfg = {
            name: String(d.name || ""), mode: d.mode === "auto" ? "auto" : "manual", tabs: d.tabs,
            slideMode: d.slideMode === "mix" || d.slideMode === "only" ? d.slideMode : "off",
            slideFit: d.slideFit === "cover" ? "cover" : "contain",
            slides: Array.isArray(d.slides) ? d.slides.filter((x: Slide) => x && x.url) : [],
          };
          const next = JSON.stringify(cfg);
          if (next !== sig) { sig = next; setScreen(cfg); writeSnap(SCREEN_SNAP_KEY, cfg); }
          // "Nhận diện": chỉ hiện nếu lệnh còn mới (so theo giờ máy chủ, không lệ thuộc đồng hồ TV) và chưa hiện lần này
          if (d.identifyAt && d.identifyAt !== lastIdent && d.serverNow - d.identifyAt < 40_000) {
            lastIdent = d.identifyAt;
            setFlash({ name: cfg.name, id });
            clearTimeout(hideT);
            hideT = setTimeout(() => setFlash(null), IDENT_SHOW_MS);
          } else if (d.identifyAt && !lastIdent) lastIdent = d.identifyAt; // lệnh cũ từ trước khi mở trang: bỏ qua
        })
        .catch(() => {});
    beat();
    const t = setInterval(beat, SCREEN_BEAT_MS);
    return () => { dead = true; clearInterval(t); clearTimeout(hideT); };
  }, []);
  return { screen, flash };
}

/** Trình chiếu toàn màn hình các hình nền admin đã tải lên (thay cho việc chép vào USB cắm vào TV).
 *  Ảnh nằm yên `seconds` giây, video phát hết mới chuyển. Hết hình cuối: `loop` thì quay lại hình đầu, không thì gọi onDone (quay về bản tin).
 *  Video hỏng / mạng yếu được TileVideo tự bỏ qua sau vài giây nên TV không đứng hình. */
function Slideshow({ slides, fit, loop, onDone }: { slides: Slide[]; fit: "contain" | "cover"; loop: boolean; onDone: () => void }) {
  const n = slides.length;
  const [idx, setIdx] = useState(0);
  const i = Math.min(idx, n - 1);
  const cur = slides[i];
  const next = useCallback(() => {
    if (i + 1 >= n) { if (loop) setIdx(0); else onDone(); } else setIdx(i + 1);
  }, [i, n, loop, onDone]);
  useEffect(() => {
    if (!cur || cur.type === "video") return;
    if (n < 2 && loop) return; // chỉ 1 hình và chạy mãi: cứ để yên, khỏi nạp lại
    const t = setTimeout(next, Math.max(3, cur.seconds) * 1000);
    return () => clearTimeout(t);
  }, [cur, n, loop, next]);
  if (!cur) return null;
  const nextOnVideo = n < 2 && loop ? undefined : next;
  return (
    <div className="fixed inset-0 z-50 cursor-none overflow-hidden bg-black" role="img" aria-label="Trình chiếu toàn màn hình">
      {cur.type === "video" ? (
        <TileVideo key={`${cur.url}-${i}`} url={cur.url} fit={fit} loop={!nextOnVideo} onDone={next} bg="bg-black" />
      ) : (
        <LocalImg key={`${cur.url}-${i}`} src={cur.url} alt="" className={`bt-fade absolute inset-0 h-full w-full ${fit === "cover" ? "object-cover" : "object-contain"}`} />
      )}
    </div>
  );
}

/** Trang toàn màn hình "Bản tin hoạt động" (/ban-tin): menu danh mục bên trái (thu gọn được) + lưới card. */
export default function BulletinPage() {
  const [allCats, setAllCats] = useState<Category[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const wx = useWeather();
  const [open, setOpen] = useState<Card | null>(null);
  const [now, setNow] = useState<Date | null>(null);
  const { screen: tv, flash } = useScreen();

  // Hình nền trình chiếu: 'only' = luôn chiếu (như cắm USB); 'mix' = chiếu sau mỗi vòng các tab (cần chế độ Tự chuyển)
  const slides = useMemo(() => tv?.slides ?? [], [tv]);
  const slidesOn = slides.length > 0 && (tv?.slideMode === "only" || (tv?.slideMode === "mix" && tv.mode === "auto"));
  const mixOn = slidesOn && tv?.slideMode === "mix";
  const [inShow, setInShow] = useState(false);
  const showing = slidesOn && (tv?.slideMode === "only" || inShow);
  useEffect(() => { if (!slidesOn) setInShow(false); }, [slidesOn]);
  const slideUrlsRef = useRef<string[]>([]);
  slideUrlsRef.current = slides.map((x) => x.url); // phải giữ lại trong bộ nhớ TV khi dọn tệp cũ
  const slideSig = slides.map((x) => `${x.url}|${x.seconds}`).join(",");

  // Màn hình này chỉ hiện những danh mục được chọn cho nó (đúng thứ tự); chưa cấu hình / cấu hình hỏng thì hiện tất cả
  const cats = useMemo(() => {
    const tabs = tv?.tabs || [];
    if (!tabs.length) return allCats;
    const by = new Map(allCats.map((c) => [c.key, c]));
    const picked = tabs.map((tb) => by.get(tb.categoryKey)).filter((c): c is Category => !!c);
    return picked.length ? picked : allCats;
  }, [allCats, tv]);

  // Thanh sáng trượt mượt giữa các danh mục: đo vị trí nút đang chọn rồi di chuyển thanh tới đó
  const navRef = useRef<HTMLElement>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [pill, setPill] = useState<{ top: number; height: number } | null>(null);
  const [pillReady, setPillReady] = useState(false); // lần đặt đầu tiên không chạy hiệu ứng trượt

  const load = useCallback(() => {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
    fetch("/api/bulletin", { cache: "no-store", signal: ctl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        const nextCats: Category[] = Array.isArray(d.categories) ? d.categories : [];
        const nextCards: Card[] = Array.isArray(d.cards) ? d.cards : [];
        // Giữ nguyên tham chiếu nếu dữ liệu không đổi: bộ đếm tự chuyển tab và các ô card không bị làm lại mỗi phút
        setAllCats((prev) => (JSON.stringify(prev) === JSON.stringify(nextCats) ? prev : nextCats));
        setCards((prev) => (JSON.stringify(prev) === JSON.stringify(nextCards) ? prev : nextCards));
        writeSnap(SNAP_KEY, { categories: nextCats, cards: nextCards });
        purgeLocalMedia(new Set([...nextCards.flatMap((c) => mediaOf(c).map((m) => m.url)), ...slideUrlsRef.current])); // dọn tệp đã lưu mà bản tin không còn dùng
        setFailed(false);
      })
      .catch(() => setFailed(true)) // lỗi mạng: cứ giữ nội dung đang hiện (từ bản chụp), một phút sau thử lại
      .finally(() => { clearTimeout(timer); setLoading(false); });
  }, []);

  // Mở trang: hiện ngay bản chụp lần trước (nếu có) rồi mới đi hỏi máy chủ — mạng yếu cũng thấy nội dung tức thì
  useEffect(() => {
    const snap = readSnap<{ categories?: Category[]; cards?: Card[] }>(SNAP_KEY);
    if (snap && Array.isArray(snap.categories) && Array.isArray(snap.cards)) {
      setAllCats(snap.categories);
      setCards(snap.cards);
      setLoading(false);
    }
    requestPersist();
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, REFRESH_MS); // màn hình treo cả ngày vẫn tự cập nhật
    return () => clearInterval(t);
  }, [load]);

  // Tải ngầm ảnh / video / PDF của các tab TV này hiển thị vào bộ nhớ của TV, theo thứ tự tab: lần mở sau lấy từ máy, không tải lại
  useEffect(() => {
    if (!cards.length || !cats.length) return;
    const rank = new Map(cats.map((c, k) => [c.key, k]));
    const urls: string[] = [];
    for (const c of cards.filter((x) => rank.has(x.categoryKey)).sort((x, y) => rank.get(x.categoryKey)! - rank.get(y.categoryKey)!)) {
      for (const m of mediaOf(c)) if (m.type !== "doc") urls.push(m.url);
    }
    const t = setTimeout(() => prefetchMedia(urls), 2500); // chờ nội dung đang hiện tải xong rồi mới tải ngầm, khỏi tranh băng thông
    return () => clearTimeout(t);
  }, [cards, cats]);

  // Hình nền trình chiếu cũng được tải ngầm vào bộ nhớ TV: đến lượt chiếu là có ngay, mạng rớt vẫn chiếu được
  useEffect(() => {
    if (!slides.length) return;
    const t = setTimeout(() => prefetchMedia(slides.map((x) => x.url)), slidesOn && tv?.slideMode === "only" ? 0 : 1500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slideSig, slidesOn]);

  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Trang chiếm trọn màn hình: khóa cuộn của thân trang, cuộn nằm trong vùng nội dung
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Mặc định chọn danh mục đầu tiên; nếu danh mục đang xem bị tắt/xóa thì quay về đầu
  useEffect(() => {
    if (cats.length && !cats.some((c) => c.key === active)) setActive(cats[0].key);
  }, [cats, active]);

  // Chế độ "Tự chuyển tab": ở mỗi tab dừng đúng số giây admin đặt rồi sang tab kế (hết vòng quay lại đầu).
  // Đang xem to một card thì tạm dừng; bấm tay đổi tab thì đếm lại từ đầu.
  const autoRotate = tv?.mode === "auto" && (cats.length > 1 || mixOn);
  // Tab bảng riêng ở lại ít nhất đủ lâu để lật hết các trang của nó
  const [boardMs, setBoardMs] = useState<Record<string, number>>({});
  const onBoardDuration = useCallback((key: string, ms: number) => setBoardMs((m) => (m[key] === ms ? m : { ...m, [key]: ms })), []);
  const dwellMs = Math.max(Math.max(5, tv?.tabs.find((tb) => tb.categoryKey === active)?.seconds || DEFAULT_TAB_SECONDS) * 1000, boardMs[active] || 0);
  useEffect(() => {
    if (!autoRotate || open || showing) return;
    const i = cats.findIndex((c) => c.key === active);
    if (i < 0) return;
    // Hết tab cuối: nếu đang bật "xen kẽ" thì chiếu hình nền toàn màn hình trước, rồi mới quay lại tab đầu
    const t = setTimeout(() => { if (i + 1 >= cats.length && mixOn) setInShow(true); else setActive(cats[(i + 1) % cats.length].key); }, dwellMs);
    return () => clearTimeout(t);
  }, [autoRotate, open, showing, mixOn, cats, active, dwellMs]);
  const endShow = useCallback(() => { setInShow(false); if (cats[0]) setActive(cats[0].key); }, [cats]);

  const measure = useCallback(() => {
    const b = btnRefs.current[active];
    if (b) setPill({ top: b.offsetTop, height: b.offsetHeight });
  }, [active]);

  useLayoutEffect(() => {
    measure();
  }, [measure, cats]);

  useEffect(() => {
    if (!pill) return;
    const t = requestAnimationFrame(() => setPillReady(true));
    return () => cancelAnimationFrame(t);
  }, [pill]);

  // Đo lại khi kích thước menu đổi (đổi cỡ cửa sổ, nạp xong phông chữ...)
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(nav);
    Object.values(btnRefs.current).forEach((b) => b && ro.observe(b));
    return () => ro.disconnect();
  }, [measure, cats]);

  // Chọn mục nằm gần mép/ngoài vùng nhìn thì cuộn RIÊNG khung menu để mục đó vào giữa.
  // Không dùng scrollIntoView: nó còn cuộn luôn cả các khung cha (kể cả khung đang overflow:hidden), làm cả thanh menu
  // (logo + danh mục) bị trượt lên và méo như lỗi trước.
  useEffect(() => {
    const nav = navRef.current;
    const b = btnRefs.current[active];
    if (!nav || !b) return;
    const margin = 28; // chừa chỗ cho 2 góc cong của tab
    const top = b.offsetTop;
    const bottom = top + b.offsetHeight;
    if (top - margin < nav.scrollTop || bottom + margin > nav.scrollTop + nav.clientHeight) {
      nav.scrollTo({ top: Math.max(0, top - (nav.clientHeight - b.offsetHeight) / 2), behavior: "smooth" });
    }
  }, [active, cats]);

  // `shown` là danh mục đang vẽ, đi sau `active` 220ms để nội dung cũ kịp mờ đi (menu vẫn đổi ngay khi bấm)
  const [shown, setShown] = useState("");
  useEffect(() => {
    if (!active || active === shown) return;
    const t = setTimeout(() => setShown(active), shown ? 220 : 0);
    return () => clearTimeout(t);
  }, [active, shown]);
  const leaving = !!shown && active !== shown;
  const cat = cats.find((c) => c.key === shown) || null;
  // Thẻ quá hạn (expiresAt) tự ẩn ngay trên TV, kể cả khi mất mạng và đang dùng bản chụp cũ; kiểm tra lại mỗi phút
  const minute = now ? Math.floor(now.getTime() / 60_000) : 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const list = useMemo(() => cards.filter((c) => c.categoryKey === shown && !(c.expiresAt && new Date(c.expiresAt).getTime() <= Date.now())), [cards, shown, minute]);

  // Màn hình TV: mọi bố cục (tự động / tùy chỉnh) được quy về các ô trên lưới cols × rows rồi giãn VỪA KHÍT khung nhìn, không cuộn.
  // - Tùy chỉnh: dùng đúng vị trí/kích thước đã thiết kế; card thêm sau khi thiết kế được xếp tiếp (vẫn nằm gọn trong khung).
  // - Tự động: tối đa 2 hàng mỗi trang; nhiều card hơn thì tự chia trang và tự lật.
  const [page, setPage] = useState(0);
  useEffect(() => setPage(0), [shown]);

  const screen = useMemo(() => {
    if (!cat || list.length === 0) return null;
    const fit = cat.fit || "contain";

    if (cat.layoutMode === "custom" && cat.blocks?.length) {
      const cols = cat.gridCols || 12;
      const rh = cat.rowHeight || 60;
      const byId = new Map(list.map((c) => [c._id, c]));
      const placed = new Set<string>();
      const cells: { x: number; y: number; w: number; h: number; card: Card }[] = [];
      for (const b of cat.blocks) {
        const card = byId.get(String(b.cardId));
        if (card) {
          cells.push({ x: b.x, y: b.y, w: b.w, h: b.h, card });
          placed.add(card._id);
        }
      }
      const w = Math.max(1, Math.round(cols / 3));
      const h = Math.max(2, Math.ceil(((w / cols) * 1200 * (9 / 16) + 44) / rh));
      let x = 0;
      let y = cells.reduce((m, b) => Math.max(m, b.y + b.h), 0);
      for (const card of list) {
        if (placed.has(card._id)) continue;
        if (x + w > cols) {
          x = 0;
          y += h;
        }
        cells.push({ x, y, w, h, card });
        x += w;
      }
      return { cols, rows: Math.max(1, cells.reduce((m, b) => Math.max(m, b.y + b.h), 0)), fit, cells, pages: 1, page: 0 };
    }

    const cols = Math.min(4, Math.max(1, cat.columns || 2));
    const perPage = cols === 1 ? 1 : cols * 2;
    const pages = Math.ceil(list.length / perPage);
    const cur = Math.min(page, pages - 1);
    const slice = list.slice(cur * perPage, (cur + 1) * perPage);
    const cells = slice.map((card, i) => ({ x: i % cols, y: Math.floor(i / cols), w: 1, h: 1, card }));
    return { cols, rows: Math.ceil(slice.length / cols), fit, cells, pages, page: cur };
  }, [cat, list, page]);

  // Nhiều trang thì tự lật mỗi 12 giây (tạm dừng khi đang xem to một card)
  const pageCount = screen?.pages ?? 1;
  useEffect(() => {
    if (pageCount < 2 || open) return;
    const t = setInterval(() => setPage((p) => (p + 1) % pageCount), 12_000);
    return () => clearInterval(t);
  }, [pageCount, open]);

  const dateText = now ? `${DOW[now.getDay()]} ngày ${now.getDate()} tháng ${now.getMonth() + 1} năm ${now.getFullYear()}` : "\u00a0";
  const clockHm = now ? `${pad(now.getHours())}:${pad(now.getMinutes())}` : "";
  const clockSs = now ? pad(now.getSeconds()) : "";
  const [courtShort] = site.courtName.split(/\s+-\s+/);
  const courtPlace = site.courtName.split(/\s+-\s+/).slice(1).join(" - ");
  const courtLine = `${courtShort.replace(/^TÒA ÁN NHÂN DÂN/i, "TAND")}${courtPlace ? ` - ${courtPlace.replace(/^THÀNH PHỐ HỒ CHÍ MINH$/i, "TP.HCM")}` : ""}`;
  // "TAND KHU VỰC 1 - TP.HCM" → "TAND Khu Vực 1 - TP.HCM": cùng kiểu chữ hoa đầu từ với tên bản tin; giữ nguyên các chữ viết tắt
  const courtTitle = courtLine.split(" ").map((w) => (/^(TAND|TP\.?HCM|HCM)$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())).join(" ");
  const ring: Ring | null = autoRotate && !open ? { id: active, ms: dwellMs } : null; // đang tự chuyển tab và không xem to thẻ nào
  const openCat = open ? allCats.find((c) => c.key === open.categoryKey) : null;

  return (
    <div className="bt-root fixed inset-0 z-50 flex overflow-clip text-ink">
      <style>{`
        @keyframes bt-fade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes bt-rise { from { opacity: 0; transform: translateY(14px) scale(.98) } to { opacity: 1; transform: none } }
        /* Phong cách Newsprint nhưng nhẹ và sáng: góc vuông (globals.css đã ép border-radius: 0), viền mực MẢNH 1px,
           nền trắng. Mỗi thẻ là MỘT khung liền: ảnh/PDF ở trên, thanh tiêu đề mỏng ở dưới.
           Thẻ thường nằm phẳng, rê chuột / focus thì nhấc lên kèm bóng cứng. */
        .bt-tile { border: 1px solid var(--ink); background: #fff; transition: transform 160ms ease-out, box-shadow 160ms ease-out }
        .bt-plain { box-shadow: 0 0 0 0 var(--ink) }
        .group:hover .bt-plain, .group:focus-visible .bt-plain { transform: translate(-2px, -2px); box-shadow: 4px 4px 0 0 var(--ink) }
        .bt-cap { border-top: 1px solid #d6d6d1; background: #fff }
        .group:hover .bt-plain .bt-cap h3, .group:focus-visible .bt-plain .bt-cap h3 { color: var(--accent) }
        /* Lưới vừa khít khung nhìn (TV): số cột/hàng đặt qua --cols/--rows, mỗi hàng chia đều chiều cao còn lại.
           Màn hình hẹp (<768px) thì xếp 1 cột và cho phép cuộn. */
        .bt-fit { display: grid; gap: 14px; grid-template-columns: minmax(0, 1fr) }
        .bt-cell { min-width: 0 }
        .bt-cell .bt-img { min-height: 200px }
        @media (min-width: 768px) {
          .bt-fit { grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); grid-template-rows: repeat(var(--rows), minmax(0, 1fr)) }
          .bt-fit > .bt-cell { grid-column: var(--gc); grid-row: var(--gr); min-height: 0 }
          .bt-cell .bt-img { min-height: 0 }
        }
        @keyframes bt-prog { from { transform: scaleX(0) } to { transform: scaleX(1) } }
        .bt-progress { transform-origin: left; animation: bt-prog linear both }
        /* Vòng đếm ngược chuyển tab: vòng mực cạn dần theo thời gian còn lại (pathLength=100 nên không phụ thuộc cỡ vòng) */
        @keyframes bt-ring { from { stroke-dashoffset: 0 } to { stroke-dashoffset: 100 } }
        .bt-ring { stroke-dasharray: 100; animation: bt-ring linear both }
        .bt-fade { animation: bt-fade .35s ease-out both }
        .bt-rise { animation: bt-rise .5s cubic-bezier(.22,1,.36,1) both }
        /* Mức độ thông báo: viền 2px + bóng cứng lệch 5px cùng màu (đỏ = khẩn, đen = lưu ý), dày hơn viền thẻ thường nên vẫn nổi bật;
           thanh tiêu đề cũng đổi nền cùng màu để đọc được từ xa. Không chữ báo thêm, không nhấp nháy.
           Khung để overflow hiện ra ngoài cho huy hiệu đè lên mép; vùng ảnh tự cắt phần thừa (.bt-media). */
        .bt-urgent { border-width: 2px; border-color: var(--accent); box-shadow: 5px 5px 0 0 var(--accent) }
        .bt-notice { border-width: 2px; border-color: var(--ink); box-shadow: 5px 5px 0 0 var(--ink) }
        .bt-urgent .bt-cap { background: var(--accent); border-color: var(--accent); color: #fff }
        .bt-notice .bt-cap { background: var(--ink); color: var(--paper) }
        .group:hover .bt-urgent, .group:focus-visible .bt-urgent { transform: translate(-2px, -2px); box-shadow: 7px 7px 0 0 var(--accent) }
        .group:hover .bt-notice, .group:focus-visible .bt-notice { transform: translate(-2px, -2px); box-shadow: 7px 7px 0 0 var(--ink) }
        .bt-badge { box-shadow: 0 0 0 3px var(--paper) }
        /* Tiêu đề nằm ở đầu card: đường kẻ và vạch nhấn chuyển xuống mép dưới của thanh */
        .bt-tile .bt-cap { border-top-width: 0; border-bottom: 1px solid #e2e2dc; padding-top: 4px; padding-bottom: 4px }
        .bt-tile.bt-urgent .bt-cap { border-bottom-color: var(--accent) }
        .bt-tile .bt-cap::before { top: auto; bottom: -1px; z-index: 1 }
        @media (prefers-reduced-motion: reduce) { .bt-fade, .bt-rise { animation: none } }
        /* ===== Tinh chỉnh: nét mảnh, gọn, chuyển động êm (chỉ dùng transform/opacity để TV yếu vẫn mượt) ===== */
        .bt-root { --ease: cubic-bezier(.22,1,.36,1) }
        /* Kẻ đôi kiểu đầu báo */
        .bt-head { border-bottom: 1px solid var(--ink); box-shadow: 0 3px 0 -1px var(--paper), 0 3px 0 0 rgba(17,17,17,.22); position: relative; z-index: 2 }
        .bt-tile { border-color: #c9c9c2; transition: transform .5s var(--ease), box-shadow .5s var(--ease), border-color .3s ease }
        .group:hover .bt-plain, .group:focus-visible .bt-plain { border-color: var(--ink); transform: translateY(-3px); box-shadow: 0 3px 0 0 var(--ink) }
        .group:active .bt-tile { transform: none; transition-duration: .1s }
        .bt-cap { position: relative; border-top-color: #e2e2dc; padding-top: 8px; padding-bottom: 8px }
        .bt-cap::before { content: ""; position: absolute; left: 0; right: 0; top: -1px; height: 2px; background: var(--accent); transform: scaleX(0); transform-origin: left; transition: transform .6s var(--ease) }
        .group:hover .bt-plain .bt-cap::before, .group:focus-visible .bt-plain .bt-cap::before { transform: scaleX(1) }
        .group:hover .bt-plain .bt-cap h3, .group:focus-visible .bt-plain .bt-cap h3 { color: var(--ink) }
        .group:hover .bt-media img, .group:focus-visible .bt-media img { scale: 1.025 }
        .bt-urgent { border-width: 1.5px; border-color: var(--accent); box-shadow: 0 3px 0 0 var(--accent) }
        .bt-notice { border-width: 1.5px; border-color: var(--ink); box-shadow: 0 3px 0 0 var(--ink) }
        .group:hover .bt-urgent, .group:focus-visible .bt-urgent { transform: translateY(-3px); box-shadow: 0 6px 0 0 var(--accent) }
        .group:hover .bt-notice, .group:focus-visible .bt-notice { transform: translateY(-3px); box-shadow: 0 6px 0 0 var(--ink) }
        /* Đổi danh mục: nội dung cũ mờ và trôi nhẹ lên, thẻ mới lần lượt hiện */
        .bt-view { transition: opacity .22s ease, transform .22s ease }
        .bt-leave { opacity: 0; transform: translateY(-8px) }
        .bt-view.bt-fade { animation-duration: .5s }
        .bt-cell.bt-rise { animation: bt-in .75s var(--ease) both }
        @keyframes bt-in { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
        .bt-pop { animation: bt-in .45s var(--ease) both }
        /* Biển nhắc không chạm màn hình: bàn tay gõ nhẹ 2 nhịp rồi nghỉ */
        /* Chu kỳ 60 giây: hiện khoảng 10 giây rồi ẩn. Muốn nhắc thường xuyên hơn thì giảm số 60s */
        .bt-peek { opacity: 0; animation: bt-peek 60s cubic-bezier(.22,1,.36,1) infinite }
        @keyframes bt-peek { 0%, 3% { opacity: 0; transform: translateY(18px) } 5%, 20% { opacity: 1; transform: none } 22%, 100% { opacity: 0; transform: translateY(18px) } }
        .bt-float { animation: bt-float 3.2s ease-in-out infinite }
        @keyframes bt-float { 0%, 100% { transform: none } 50% { transform: translateY(-5px) } }
        .bt-hand { animation: bt-tap 5s ease-in-out infinite }
        @keyframes bt-tap { 0%, 70%, 100% { transform: none } 76%, 88% { transform: scale(.84) } 82%, 94% { transform: scale(1.06) } }
        @media (prefers-reduced-motion: reduce) { .bt-root *, .bt-root *::before { animation: none !important; transition: none !important; scale: none !important } .bt-root .bt-peek { animation: bt-peek-still 60s infinite !important } }
        @keyframes bt-peek-still { 0%, 3% { opacity: 0 } 5%, 20% { opacity: 1 } 22%, 100% { opacity: 0 } }
      `}</style>
      {/* ---------- Menu danh mục bên trái (thu gọn được) ---------- */}
      {/* Khung ngoài chỉ co/giãn bề rộng; khối trong luôn giữ bề rộng cố định nên bố cục các mục không bị vỡ khi thu gọn */}
      <aside
        className={`shrink-0 overflow-clip bg-paper transition-[width] duration-500 ease-[cubic-bezier(.22,1,.36,1)] ${collapsed ? "w-0" : "w-[72px] border-r border-neutral-300 sm:w-[76px]"}`}
        aria-label="Danh mục bản tin"
        aria-hidden={collapsed}
      >
      <div className="flex h-full w-[72px] flex-col sm:w-[76px]">
        <div className={`flex ${BAR_H} shrink-0 items-center justify-center border-b border-neutral-300 px-2`}>
          {site.logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={site.logo} alt="Quốc huy Tòa án nhân dân" className={`${LOGO_H} w-auto object-contain`} />
          )}
        </div>
        {/* Ẩn thanh cuộn nhưng vẫn cuộn được (lăn chuột / vuốt) */}
        <nav
          ref={navRef}
          className="relative flex-1 overflow-y-auto overflow-x-hidden py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          // Mờ dần 14px ở mép trên/dưới: khi tự cuộn tay mà tab sát mép thì phần bị cắt cũng không lộ vết cắt cứng
          style={{ maskImage: "linear-gradient(to bottom, transparent, #000 14px, #000 calc(100% - 14px), transparent)", WebkitMaskImage: "linear-gradient(to bottom, transparent, #000 14px, #000 calc(100% - 14px), transparent)" }}
        >
          {/* Mục đang chọn: khối xám nhạt có vạch đỏ ở mép trái, trượt nhanh khi đổi mục */}
          {pill && (
            <span
              aria-hidden
              className={`pointer-events-none absolute inset-x-0 top-0 bg-[var(--page)] ${pillReady ? "transition-[transform,height] duration-500 ease-[cubic-bezier(.22,1,.36,1)]" : ""}`}
              style={{ height: pill.height, transform: `translateY(${pill.top}px)` }}
            >
              <span className="absolute inset-y-3 left-0 w-[3px] bg-accent" />
            </span>
          )}
          {cats.map((c) => {
            const on = c.key === active;
            return (
              <button
                key={c.key}
                ref={(el) => {
                  btnRefs.current[c.key] = el;
                }}
                type="button"
                onClick={() => setActive(c.key)}
                aria-current={on ? "true" : undefined}
                tabIndex={collapsed ? -1 : 0}
                // Icon trên, tên dưới; chữ đậm màu mực khi đang chọn, xám khi chưa chọn
                className={`group relative z-10 flex min-h-[64px] w-full flex-col items-center justify-center gap-1 py-2.5 pl-2 pr-1 text-center transition-colors duration-300 focus-visible:outline-none ${on ? "text-ink" : "text-neutral-500 hover:text-ink"}`}
              >
                {!on && <span aria-hidden className="absolute inset-0 bg-black/0 transition-colors duration-200 group-hover:bg-black/5 group-focus-visible:bg-black/5" />}
                <BulletinIcon name={boardIcon(c.key, c.icon)} className={`relative h-[22px] w-[22px] transition-transform duration-500 ease-[cubic-bezier(.22,1,.36,1)] ${on ? "-translate-y-0.5 scale-110" : "group-hover:scale-105 group-active:scale-95"}`} />
                <span className={`relative line-clamp-2 text-[11.5px] leading-tight ${on ? "font-bold" : ""}`}>{c.label}</span>
              </button>
            );
          })}
        </nav>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          tabIndex={collapsed ? -1 : 0}
          className="flex h-9 shrink-0 items-center justify-center border-t border-neutral-300 text-neutral-500 hover:text-ink"
          aria-label="Thu gọn menu danh mục"
          title="Thu gọn menu"
        >
          <IconChevron left className="h-4 w-4" />
        </button>
      </div>
      </aside>

      {/* ---------- Vùng nội dung ---------- */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        {/* Đầu báo gọn: nền giấy, kẻ mảnh bên dưới. Trái: tên bản tin + dòng đơn vị · ngày; phải: thời tiết + đồng hồ */}
        <header className={`relative flex ${BAR_H} shrink-0 items-center gap-3 bt-head bg-paper px-4 sm:px-5`}>
          {collapsed && (
            // Nút mở menu: trong suốt, nằm gọn trong lề trái của header (không chiếm chỗ), chỉ rõ lên khi rê chuột hoặc Tab tới
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="absolute inset-y-0 left-0 z-20 flex w-4 items-center justify-center bg-transparent text-ink opacity-15 transition-opacity duration-300 hover:opacity-100 focus-visible:opacity-100 sm:w-5"
              aria-label="Mở menu danh mục"
              title="Mở menu danh mục"
            >
              <IconChevron className="h-4 w-4" />
            </button>
          )}
          {/* Menu đang thu gọn thì logo không còn ở sidebar → hiện ở đầu header để không bị mất */}
          {collapsed && site.logo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={site.logo} alt="Quốc huy Tòa án nhân dân" className={`bt-fade ${LOGO_H} w-auto shrink-0 object-contain`} />
          )}
          {/* Từ 1536px trở lên khối tiêu đề không bị co: tên bản tin và tên đơn vị luôn hiện ĐỦ; nhãn danh mục bên phải co/xuống dòng thay */}
          <div className="min-w-0 flex-1 2xl:min-w-max">
            {/* Một hàng, CÙNG cỡ chữ: tên bản tin (đậm, mực đen) | vạch đứng mảnh | tên đơn vị (vừa, xám đậm). Chỉ khác độ đậm và màu nên hai nửa cân nhau */}
            <h1 className="flex min-w-0 items-center gap-3 font-serif text-lg leading-none tracking-tight sm:gap-3.5 sm:text-2xl">
              <span className="shrink-0 font-extrabold">Bản Tin Hoạt Động</span>
              <span aria-hidden className="h-4 w-px shrink-0 bg-neutral-400 sm:h-6" />
              <span className="min-w-0 truncate font-normal text-neutral-600">{courtTitle}</span>
            </h1>
            <p className="mt-1.5 flex min-w-0 items-center gap-2 font-mono text-[11px] uppercase tracking-widest text-neutral-600 sm:text-xs">
              <span aria-hidden className="hidden h-1.5 w-1.5 shrink-0 bg-accent sm:block" />
              <span className="hidden truncate sm:block">{dateText}</span>
            </p>
          </div>
          {wx && <WeatherBadge wx={wx} ring={ring} compact={collapsed} />}
          {/* Menu đóng: chỗ dự báo 2 ngày tới đổi thành "đang xem danh mục nào". Menu mở: giữ như cũ */}
          {collapsed && cat && <CurrentCategory cat={cat} index={Math.max(0, cats.findIndex((c) => c.key === cat.key))} total={cats.length} />}
          <div className="flex shrink-0 items-center gap-3 md:border-l md:border-neutral-300 md:pl-4">
            {/* Chưa có thời tiết (nơi vòng đếm ngược thường nằm) thì vòng đếm ngược hiện tạm cạnh đồng hồ, rất nhỏ */}
            {!wx && ring && <RingDeg ring={ring} className="h-3.5 w-3.5 shrink-0" />}
            <p className="shrink-0 font-mono text-2xl font-light tabular-nums leading-none sm:text-[28px]" suppressHydrationWarning>
              {clockHm}<span className="text-base text-neutral-400 sm:text-xl">:{clockSs}</span>
            </p>
          </div>
        </header>

        {/* Trên TV/màn hình rộng: không cuộn, nội dung luôn nằm gọn trong khung. Màn hình hẹp vẫn cuộn được. */}
        <main className="relative flex min-h-0 flex-1 flex-col overflow-y-auto p-3 sm:p-4 md:overflow-hidden">
          {loading && <p className="py-20 text-center font-mono text-sm uppercase tracking-widest text-neutral-500">Đang tải bản tin…</p>}
          {!loading && failed && cats.length === 0 && <p className="py-20 text-center text-neutral-700">Không tải được bản tin. Hệ thống sẽ tự thử lại.</p>}
          {!loading && !failed && cats.length === 0 && <p className="py-20 text-center font-serif text-2xl text-neutral-600">Chưa có danh mục bản tin nào.</p>}

          {cat && (
            <div key={cat.key} className={`bt-view bt-fade flex min-h-0 flex-1 flex-col ${leaving ? "bt-leave" : ""}`}>
              {cat.description && <p className="mb-2 line-clamp-2 shrink-0 text-sm text-neutral-700">{cat.description}</p>}
              {isBoard(cat.key) ? (
                <InfoBoards key={cat.key} boardKey={cat.key} onDuration={onBoardDuration} />
              ) : list.length === 0 || !screen ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-2 text-neutral-500">
                  <BulletinIcon name={boardIcon(cat.key, cat.icon)} className="h-10 w-10 opacity-40" />
                  <p className="font-serif text-xl">{cat.label}: chưa có nội dung.</p>
                </div>
              ) : (
                <ul key={screen.page} className="bt-fit min-h-0 flex-1" style={{ "--cols": screen.cols, "--rows": screen.rows } as React.CSSProperties}>
                  {screen.cells.map((b, i) => {
                    const pr = prOf(b.card);
                    const imgs = slidesOf(b.card);
                    const all = mediaOf(b.card);
                    const file = all[0]; // chỉ có Word/Excel: hiện nhãn loại tệp cho dễ nhận ra
                    return (
                      <li
                        key={b.card._id}
                        className="bt-cell bt-rise"
                        style={{ "--gc": `${b.x + 1} / span ${b.w}`, "--gr": `${b.y + 1} / span ${b.h}`, animationDelay: `${Math.min(i, 8) * 60}ms` } as React.CSSProperties}
                      >
                        <button type="button" onClick={() => setOpen(b.card)} className="group block h-full w-full text-left">
                          {/* Một khung liền: vùng ảnh/PDF + thanh tiêu đề. Thông báo Khẩn/Lưu ý: khung và thanh tiêu đề đổi màu, thêm huy hiệu ở mép */}
                          <div className={`bt-tile relative flex h-full w-full flex-col ${pr === "urgent" ? "bt-urgent" : pr === "notice" ? "bt-notice" : "bt-plain"}`}>
                            {pr && <PriorityBadge p={pr} />}
                            <div className={`bt-cap flex shrink-0 items-center px-3 py-1.5 ${pr ? "pr-14" : ""}`}>
                              <div className="min-w-0 flex-1 text-[13px] lg:text-sm">
                              <h3 className="truncate font-serif font-bold leading-snug transition-colors" title={b.card.title}>{b.card.title}</h3>
                              </div>
                            </div>
                            <div className="bt-img bt-media relative min-h-0 flex-1 overflow-hidden bg-white">
                              {imgs.length > 0 ? (
                                <TileSlides imgs={imgs} title={b.card.title} fit={screen.fit} ms={Math.min(120, Math.max(2, b.card.slideSeconds || 8)) * 1000} extra={all.length > 1 && imgs.length < 2 ? `${all.length} mục` : undefined} /> // 1 mục: đứng yên; nhiều mục: lần lượt từng mục
                              ) : (
                                <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center text-ink">
                                  {file && <span className="bg-ink px-2.5 py-1 font-mono text-xs font-bold uppercase text-paper">{(file.url.split(".").pop() || "TỆP").slice(0, 4)}</span>}
                                  <span className="font-serif text-xl font-bold">{b.card.title}</span>
                                </div>
                              )}
                              {all.length > 1 && imgs.length === 0 && (
                                <span className="pointer-events-none absolute bottom-2 right-2 bg-ink px-2.5 py-1 font-mono text-[11px] font-bold uppercase tracking-wide text-paper">{all.length} mục</span>
                              )}
                            </div>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
          {screen && screen.pages > 1 && (
            <div className="absolute bottom-[2px] left-1/2 z-20 -translate-x-1/2 flex items-center gap-1.5" role="group" aria-label="Chuyển trang">
              {Array.from({ length: screen.pages }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setPage(i)}
                  aria-label={`Trang ${i + 1}`}
                  aria-current={i === screen.page ? "true" : undefined}
                  className={`relative h-1.5 transition-all duration-300 before:absolute before:-inset-x-1 before:-inset-y-3 before:content-[''] ${i === screen.page ? "w-5 bg-ink" : "w-1.5 bg-neutral-400 hover:bg-neutral-600"}`}
                />
              ))}
            </div>
          )}
        </main>

        {/* ---------- Biển nhắc góc dưới phải ---------- */}
        <div role="note" className="bt-peek pointer-events-none absolute bottom-4 right-4 z-[5] select-none">
          <div className="bt-float flex h-11 items-stretch border border-ink bg-paper shadow-[0_3px_0_0_var(--ink)]">
          <span className="flex w-11 items-center justify-center bg-accent text-white" aria-hidden>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="bt-hand h-7 w-7">
              <path d="M9 13V5.5a1.5 1.5 0 0 1 3 0V11l5.2 1a2 2 0 0 1 1.6 2.3l-.8 4.9a2 2 0 0 1-2 1.8h-4.6a2 2 0 0 1-1.6-.8L6 15.5a1.5 1.5 0 0 1 2.2-2z" />
              <path d="M3 3l18 18" strokeWidth={2.2} />
            </svg>
          </span>
          <span className="flex items-center px-3.5 text-sm font-bold sm:text-base">Vui lòng không chạm vào màn hình</span>
          </div>
        </div>
      </div>

      {/* ---------- Trình chiếu toàn màn hình (hình nền admin tải lên) ---------- */}
      {showing && <Slideshow key={slideSig} slides={slides} fit={tv?.slideFit === "cover" ? "cover" : "contain"} loop={tv?.slideMode === "only"} onDone={endShow} />}

      {/* ---------- Nhận diện màn hình (quản trị bấm "Nhận diện") ---------- */}
      {flash && (
        <div className="bt-fade pointer-events-none fixed inset-0 z-[60] flex flex-col items-center justify-center gap-4 bg-ink/95 p-8 text-center text-paper" role="status">
          <p className="font-mono text-sm uppercase tracking-[0.3em] text-neutral-400 sm:text-base">Màn hình này là</p>
          <p className="font-serif text-4xl font-black leading-tight sm:text-7xl">{flash.name || "Chưa đặt tên"}</p>
          <p className="font-mono text-xs text-neutral-400 sm:text-sm">Mã: {flash.id}</p>
        </div>
      )}

      {/* ---------- Xem to 1 card ---------- */}
      {open && (
        <div className="bt-fade absolute inset-0 z-10 flex items-center justify-center bg-black/85 p-3 sm:p-6" onClick={() => setOpen(null)} role="dialog" aria-modal="true" aria-label={open.title}>
          <div className={`bt-pop flex max-h-full w-full flex-col border bg-paper ${open.priority === "urgent" ? "border-accent" : "border-ink"} ${MODAL_BOX}`} onClick={(e) => e.stopPropagation()}>
            <div className="flex shrink-0 items-center gap-4 border-b border-ink px-4 py-3">
              <div className="min-w-0 flex-1">
                {openCat && <p className="truncate font-mono text-[11px] uppercase tracking-widest text-neutral-600">{openCat.label}</p>}
                <h2 className="font-serif text-xl font-black leading-snug sm:text-2xl">{open.title}</h2>
              </div>
              <a href={`/ban-tin/${open._id}`} target="_blank" rel="noreferrer" className="flex min-h-[44px] shrink-0 items-center border border-ink px-4 text-sm font-semibold hover:bg-ink hover:text-paper">Trang chi tiết</a>
              <button type="button" onClick={() => setOpen(null)} className="min-h-[44px] shrink-0 border border-ink px-4 font-mono text-xs font-bold uppercase tracking-widest transition-colors hover:bg-ink hover:text-paper">Đóng</button>
            </div>
            {/* Mỗi lúc hiện 1 ảnh/tệp, ảnh tự chuyển sau vài giây; phần mô tả nằm dưới */}
            <div className="flex min-h-0 flex-1 flex-col">
              <MediaViewer key={open._id} items={mediaOf(open)} title={open.title} />
              {((!mediaOf(open).length && open.caption) || open.linkUrl) && (
                <div className="max-h-[30vh] shrink-0 space-y-3 overflow-y-auto border-t border-neutral-300 p-4">
                  {!mediaOf(open).length && open.caption && <p className="whitespace-pre-line text-base leading-relaxed">{open.caption}</p>}
                  {open.linkUrl && (
                    <a href={open.linkUrl} target="_blank" rel="noopener noreferrer" className="inline-block bg-ink px-4 py-2 text-sm font-semibold text-paper hover:bg-accent">Xem bài gốc</a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}