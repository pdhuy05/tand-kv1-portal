/**
 * Kiểm tra môi trường dùng chung cho cả module /gioi-thieu (trước đây mỗi file tự viết một bản).
 * Tất cả chỉ chạy ở trình duyệt; gọi trong useEffect hoặc sự kiện, không gọi khi render phía máy chủ.
 */
const mq = (q: string) => typeof window !== "undefined" && window.matchMedia(q).matches;

export const prefersReducedMotion = () => mq("(prefers-reduced-motion: reduce)");
/** Màn hình nhỏ hoặc cảm ứng: giảm chất lượng 3D, bỏ hiệu ứng theo con trỏ. */
export const isSmallScreen = () => mq("(max-width: 767px)") || mq("(pointer: coarse)");
export const hasFinePointer = () => mq("(hover: hover) and (pointer: fine)");
export const canHover = () => !mq("(hover: none)");

let webgl2: boolean | undefined;
/** WebGL2 có dùng được không (kết quả được nhớ lại, chỉ thử tạo ngữ cảnh một lần). */
export function canWebGL2(): boolean {
  if (typeof document === "undefined") return false;
  if (webgl2 === undefined) {
    try { webgl2 = !!document.createElement("canvas").getContext("webgl2"); } catch { webgl2 = false; }
  }
  return webgl2;
}

export const scrollBehavior = (): ScrollBehavior => (prefersReducedMotion() ? "auto" : "smooth");

/** Cuộn tới một chương và ghi #id lên địa chỉ (không thêm mục vào lịch sử trình duyệt). */
export function goToChapter(id: string) {
  document.getElementById(id)?.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  history.replaceState(null, "", `#${id}`);
}