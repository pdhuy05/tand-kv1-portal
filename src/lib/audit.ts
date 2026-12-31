import { connectDB } from "@/lib/db";
import AuditLog from "@/models/AuditLog";

/** Ghi một dòng nhật ký, không chờ và không bao giờ làm hỏng yêu cầu đang xử lý. */
export function audit(e: { admin: string; ip: string; action: string; detail?: string }) {
  connectDB()
    .then(() => AuditLog.create({ admin: e.admin, ip: e.ip, action: e.action.slice(0, 200), detail: (e.detail || "").slice(0, 300) }))
    .catch(() => {});
}