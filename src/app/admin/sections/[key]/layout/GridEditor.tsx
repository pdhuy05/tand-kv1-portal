"use client";

import GridLayout, { WidthProvider } from "react-grid-layout/legacy";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import type { LayoutItem, Posting } from "./page";

const ReactGridLayout = WidthProvider(GridLayout);

const TYPE_LABEL: Record<string, string> = { pdf: "PDF", image: "Ảnh", doc: "Văn bản" };

const ctrlBtn = "rgl-cancel min-h-6 border px-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors";

export default function GridEditor({
  cols,
  rowHeight,
  gap,
  items,
  postingById,
  onChange,
  onRemove,
  justAddedId,
}: {
  cols: number;
  rowHeight: number;
  gap: number;
  items: LayoutItem[];
  postingById: Map<string, Posting>;
  onChange: (items: LayoutItem[]) => void;
  onRemove: (postingId: string) => void;
  justAddedId?: string | null;
}) {
  const rglLayout = items.map((it) => ({ i: it.postingId, x: it.x, y: it.y, w: it.w, h: it.h }));

  // Cỡ nhanh theo chiều ngang để khỏi phải kéo tay
  const presets = [
    { label: "1/3", w: Math.max(1, Math.round(cols / 3)) },
    { label: "1/2", w: Math.max(1, Math.round(cols / 2)) },
    { label: "Cả dòng", w: cols },
  ];
  const setWidth = (postingId: string, w: number) =>
    onChange(items.map((it) => (it.postingId === postingId ? { ...it, w, x: Math.min(it.x, cols - w) } : it)));

  return (
    <ReactGridLayout
      className="layout"
      layout={rglLayout}
      cols={cols}
      rowHeight={rowHeight}
      margin={[gap, gap]}
      containerPadding={[0, 0]}
      compactType={null}
      preventCollision={false}
      draggableCancel=".rgl-cancel"
      onLayoutChange={(l) => {
        onChange(l.map((it) => ({ postingId: it.i, x: it.x, y: it.y, w: it.w, h: it.h })));
      }}
    >
      {items.map((it) => {
        const p = postingById.get(it.postingId);
        const justAdded = justAddedId === it.postingId;
        return (
          <div
            key={it.postingId}
            className={`group relative flex cursor-grab select-none flex-col justify-between overflow-hidden border border-[var(--ink)] bg-paper p-3 transition-shadow active:cursor-grabbing ${
              justAdded ? "animate-[popIn_.35s_ease_both]" : ""
            }`}
          >
            <div className="min-h-0">
              <p className="line-clamp-3 text-sm font-semibold leading-snug text-[var(--ink)]">{p?.title || "(đã xóa)"}</p>
              {p?.fileType && (
                <span className="mt-1.5 inline-block bg-[var(--ink)] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-widest text-paper">
                  {TYPE_LABEL[p.fileType] || p.fileType}
                </span>
              )}
            </div>

            <span className="pointer-events-none font-mono text-[10px] tracking-widest text-[var(--muted)]">
              {it.w} × {it.h}
            </span>

            {/* Thao tác nhanh: hiện khi rê chuột (luôn hiện trên màn hình cảm ứng) */}
            <div className="rgl-cancel absolute right-1.5 top-1.5 flex gap-1 bg-paper opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
              {presets.map((pr) => (
                <button
                  key={pr.label}
                  type="button"
                  onClick={() => setWidth(it.postingId, pr.w)}
                  aria-pressed={it.w === pr.w}
                  title={`Chiều ngang ${pr.label}`}
                  className={`${ctrlBtn} ${it.w === pr.w ? "border-[var(--ink)] bg-[var(--ink)] text-paper" : "border-[var(--line)] hover:bg-[var(--page)]"}`}
                >
                  {pr.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onRemove(it.postingId)}
                aria-label="Bỏ khỏi layout"
                title="Bỏ khỏi layout"
                className={`${ctrlBtn} border-[var(--line)] text-sm leading-none hover:border-red-600 hover:bg-red-600 hover:text-white`}
              >
                ×
              </button>
            </div>
          </div>
        );
      })}
    </ReactGridLayout>
  );
}