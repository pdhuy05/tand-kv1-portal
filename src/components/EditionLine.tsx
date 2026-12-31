"use client";

import { useEffect, useState } from "react";

/** Dòng ngày tháng (bên trái) và tên ấn bản (bên phải) ở đầu trang. Ngày lấy ở phía trình duyệt để luôn đúng
 *  ngày người đọc mở trang (nếu tính ở máy chủ, trang được build sẵn sẽ bị "đóng băng" ngày cũ). */
export default function EditionLine({ place }: { place: string }) {
  const [date, setDate] = useState("");

  useEffect(() => {
    setDate(
      new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "long", year: "numeric" }),
    );
  }, []);

  return (
    <div className="flex items-center justify-between gap-4 font-mono text-xs tracking-wide text-neutral-600 sm:text-sm">
      <span className="min-h-[1lh]" suppressHydrationWarning>
        {date}
      </span>
      <span className="hidden sm:inline">{place}</span>
    </div>
  );
}