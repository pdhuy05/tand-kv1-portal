// Hiện ngay khi chuyển vào /gioi-thieu, trước khi trang sẵn sàng: nền và khung chữ giữ chỗ để bố cục không nhảy.
export default function Loading() {
  return (
    <main aria-busy="true" aria-live="polite" style={{ minHeight: "100svh", display: "grid", placeItems: "center", background: "#f4f2ed", color: "#46505f" }}>
      <p style={{ font: "500 13px/1 var(--font-nunito), system-ui, sans-serif", letterSpacing: ".16em", textTransform: "uppercase" }}>Đang tải hồ sơ Tòa án…</p>
    </main>
  );
}