import type { Metadata } from "next";
import AdminShell from "./AdminShell";

// absolute: bỏ qua mẫu tiêu đề của trang công khai. noindex: không cho công cụ tìm kiếm lập chỉ mục khu quản trị.
export const metadata: Metadata = { title: { absolute: "Quản trị · Lịch xét xử" }, robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}