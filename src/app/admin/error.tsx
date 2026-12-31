"use client";

import ErrorPanel from "@/components/ErrorPanel";

// Lỗi trong một trang quản trị chỉ thay phần nội dung, thanh menu quản trị vẫn dùng được.
export default function AdminError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorPanel {...props} admin />;
}