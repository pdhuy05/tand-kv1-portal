"use client";

import ErrorPanel from "@/components/ErrorPanel";

// Bắt lỗi xảy ra trong từng trang công khai; đầu báo, menu và chân trang vẫn giữ nguyên.
export default function Error(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorPanel {...props} />;
}