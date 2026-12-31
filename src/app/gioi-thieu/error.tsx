"use client";

import ErrorPanel from "@/components/ErrorPanel";

// Lỗi riêng của trang Giới thiệu: hiện khung báo lỗi chung (có nút "Thử lại"), đầu báo và chân trang của site vẫn giữ nguyên.
export default function GioiThieuError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorPanel {...props} />;
}