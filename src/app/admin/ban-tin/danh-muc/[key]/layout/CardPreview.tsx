"use client";

import { useEffect, useState } from "react";
import { mediaUrl } from "@/lib/media";
import type { CardLite } from "./page";

type PdfViewport = { width: number; height: number };
type PdfPageObj = { getViewport: (o: { scale: number }) => PdfViewport; render: (o: { canvasContext: CanvasRenderingContext2D; viewport: PdfViewport }) => { promise: Promise<void> }; cleanup?: () => void };
type PdfDoc = { getPage: (n: number) => Promise<PdfPageObj>; destroy?: () => void };
type PdfLib = { GlobalWorkerOptions: { workerSrc: string }; getDocument: (o: { url: string; isEvalSupported?: boolean }) => { promise: Promise<PdfDoc> } };

const PDFJS_SRC = "/pdfjs/pdf.min.js";
const PDFJS_WORKER = "/pdfjs/pdf.worker.min.js";
const THUMB_W = 720; // bề ngang ảnh xem trước (px)

let libP: Promise<PdfLib> | null = null;
const loadLib = (): Promise<PdfLib> => {
  if (!libP) {
    libP = new Promise<PdfLib>((res, rej) => {
      const w = window as unknown as { pdfjsLib?: PdfLib };
      const ok = () => { if (w.pdfjsLib) { w.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; res(w.pdfjsLib); } else { libP = null; rej(new Error("pdf.js không khởi tạo được")); } };
      if (w.pdfjsLib) return ok();
      const sc = document.createElement("script");
      sc.src = PDFJS_SRC;
      sc.async = true;
      sc.onload = ok;
      sc.onerror = () => { libP = null; rej(new Error("Không nạp được /pdfjs/pdf.min.js")); };
      document.head.appendChild(sc);
    });
  }
  return libP;
};

const cache = new Map<string, Promise<string>>();
const firstPage = (url: string): Promise<string> => {
  let p = cache.get(url);
  if (!p) {
    p = (async () => {
      const lib = await loadLib();
      // isEvalSupported: false — chặn lỗ hổng CVE-2024-4367 (PDF độc hại chạy được JavaScript)
      const doc = await lib.getDocument({ url, isEvalSupported: false }).promise;
      const page = await doc.getPage(1);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.min(3, THUMB_W / base.width) });
      const canvas = document.createElement("canvas");
      canvas.width = Math.ceil(vp.width);
      canvas.height = Math.ceil(vp.height);
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Không tạo được canvas");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const blob = await new Promise<Blob>((r, j) => canvas.toBlob((b) => (b ? r(b) : j(new Error("toBlob"))), "image/jpeg", 0.85));
      page.cleanup?.();
      doc.destroy?.();
      canvas.width = canvas.height = 0;
      return URL.createObjectURL(blob);
    })();
    p.catch(() => cache.delete(url)); // lỗi thì lần sau cho thử lại
    cache.set(url, p);
  }
  return p;
};

export default function CardPreview({ card, fit = "contain", className = "", empty = "Không có ảnh" }: { card?: Pick<CardLite, "coverUrl" | "coverType">; fit?: "contain" | "cover"; className?: string; empty?: string }) {
  const url = card?.coverUrl || "";
  const type = card?.coverType;
  const [pdfSrc, setPdfSrc] = useState("");
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setBad(false);
    setPdfSrc("");
    if (type !== "pdf" || !url) return;
    let off = false;
    firstPage(mediaUrl(url)).then((s) => !off && setPdfSrc(s)).catch(() => !off && setBad(true));
    return () => { off = true; };
  }, [url, type]);

  const fitCls = fit === "cover" ? "object-cover" : "object-contain";
  const box = `pointer-events-none h-full w-full ${fitCls} ${className}`;
  const note = (t: string) => <div className="flex h-full w-full items-center justify-center p-2 text-center font-mono text-[10px] uppercase tracking-widest text-neutral-500">{t}</div>;

  if (!url || bad) return note(bad ? "Không xem trước được" : empty);
  if (type === "image") {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={mediaUrl(url)} alt="" draggable={false} onError={() => setBad(true)} className={box} />;
  }
  if (type === "video") {
    return (
      <div className="relative h-full w-full bg-black">
        <video src={`${mediaUrl(url)}#t=0.1`} muted playsInline preload="metadata" className={box} />
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-2xl text-white/90 drop-shadow">▶</span>
      </div>
    );
  }
  if (type === "pdf") {
    if (!pdfSrc) return note("Đang vẽ PDF…");
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={pdfSrc} alt="" draggable={false} className={box} />;
  }
  return note("Không xem trước");
}