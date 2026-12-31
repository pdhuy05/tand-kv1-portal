"use client";

import GridLayout, { WidthProvider } from "react-grid-layout/legacy";
import "react-grid-layout/css/styles.css";
import "react-resizable/css/styles.css";
import type { BlockItem, CardLite } from "./page";
import CardPreview from "./CardPreview";

const ReactGridLayout = WidthProvider(GridLayout);

const ctrlBtn = "rgl-cancel min-h-6 border px-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors";

export default function GridEditor({
  cols,
  rowPx,
  gap,
  fit,
  items,
  cardById,
  onChange,
  onBegin,
  onRemove,
  onSetWidth,
  justAddedId,
}: {
  cols: number;
  rowPx: number;
  gap: number;
  fit: "contain" | "cover";
  items: BlockItem[];
  cardById: Map<string, CardLite>;
  onChange: (items: BlockItem[]) => void;
  onBegin: () => void;
  onRemove: (cardId: string) => void;
  onSetWidth: (cardId: string, w: number) => void;
  justAddedId?: string | null;
}) {
  const rglLayout = items.map((it) => ({ i: it.cardId, x: it.x, y: it.y, w: it.w, h: it.h }));
  const presets = [
    { label: "1/3", w: Math.max(1, Math.round(cols / 3)) },
    { label: "1/2", w: Math.max(1, Math.round(cols / 2)) },
    { label: "Cả dòng", w: cols },
  ];

  return (
    <ReactGridLayout
      className="layout"
      layout={rglLayout}
      cols={cols}
      rowHeight={rowPx}
      margin={[gap, gap]}
      containerPadding={[0, 0]}
      compactType={null}
      preventCollision={true}
      onDragStart={() => onBegin()}
      onResizeStart={() => onBegin()}
      draggableCancel=".rgl-cancel"
      onLayoutChange={(l) => onChange(l.map((it) => ({ cardId: it.i, x: it.x, y: it.y, w: it.w, h: it.h })))}
    >
      {items.map((it) => {
        const c = cardById.get(it.cardId);
        return (
          <div
            key={it.cardId}
            className={`group relative flex cursor-grab select-none flex-col overflow-hidden border border-[var(--ink)] bg-paper p-1.5 active:cursor-grabbing ${justAddedId === it.cardId ? "animate-[popIn_.35s_ease_both]" : ""} ${c?.active === false ? "opacity-60" : ""}`}
          >
            <p className="mb-1 line-clamp-2 shrink-0 text-xs font-semibold leading-tight text-[var(--ink)]">{c?.title || "(đã xóa)"}</p>
            <div className="min-h-0 flex-1 overflow-hidden border border-[var(--line)] bg-white">
              <CardPreview card={c} fit={fit} />
            </div>
            <span className="pointer-events-none absolute bottom-2.5 left-2.5 bg-[var(--ink)]/80 px-1 font-mono text-[10px] tracking-widest text-paper">
              {it.w} × {it.h}
            </span>

            {/* Thao tác nhanh: hiện khi rê chuột (luôn hiện trên màn hình cảm ứng) */}
            <div className="rgl-cancel absolute right-1.5 top-1.5 flex gap-1 bg-paper opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100">
              {presets.map((pr) => (
                <button
                  key={pr.label}
                  type="button"
                  onClick={() => onSetWidth(it.cardId, pr.w)}
                  aria-pressed={it.w === pr.w}
                  title={`Chiều ngang ${pr.label} (tự chỉnh chiều cao theo ảnh 16:9)`}
                  className={`${ctrlBtn} ${it.w === pr.w ? "border-[var(--ink)] bg-[var(--ink)] text-paper" : "border-[var(--line)] hover:bg-[var(--page)]"}`}
                >
                  {pr.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => onRemove(it.cardId)}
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