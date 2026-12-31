/* Thanh tải dùng chung.
   <LoadBar />                      → chưa biết tiến độ (vệt sáng chạy)
   <LoadBar value={f.pct} />        → có phần trăm (0–100)                */
type Props = { value?: number; label?: string; className?: string };

export default function LoadBar({ value, label = "Đang tải…", className }: Props) {
  const known = typeof value === "number" && Number.isFinite(value);
  const pct = known ? Math.round(Math.min(100, Math.max(0, value))) : undefined;

  return (
    <div className={`lb ${className || ""}`}>
      <style>{`
        .lb { width: min(320px, 100%); margin-inline: auto; }
        .lb-head { display: flex; justify-content: space-between; gap: 12px; margin-bottom: 8px; font-size: 14px; font-weight: 600; }
        .lb-num { font-variant-numeric: tabular-nums; }
        /* Khung viền đậm, cùng kiểu với các thẻ trong trang quản trị */
        .lb-track { height: 14px; padding: 2px; border: 2px solid currentColor; }
        .lb-fill { position: relative; height: 100%; overflow: hidden; background: linear-gradient(90deg, #8f1d1d, #c62828 60%, #e0a526); }
        .lb-fill[data-known="1"] { transition: width .35s ease; }
        .lb-fill[data-known="1"]::after { content: ""; position: absolute; inset: 0;
          background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.55) 50%, transparent 70%);
          animation: lb-shine 1.4s linear infinite; }
        .lb-fill[data-known="0"] { width: 40%; animation: lb-run 1.3s cubic-bezier(.65,0,.35,1) infinite alternate; }
        @keyframes lb-shine { from { transform: translateX(-100%) } to { transform: translateX(100%) } }
        @keyframes lb-run { from { transform: translateX(0) } to { transform: translateX(150%) } }
        @media (prefers-reduced-motion: reduce) {
          .lb-fill, .lb-fill::after { animation: none !important; transition: none !important; }
          .lb-fill[data-known="0"] { width: 100%; opacity: .5; }
        }
      `}</style>
      <div className="lb-head">
        <span>{label}</span>
        {known && <span className="lb-num">{pct}%</span>}
      </div>
      <div className="lb-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className="lb-fill" data-known={known ? "1" : "0"} style={known ? { width: `${pct}%` } : undefined} />
      </div>
    </div>
  );
}