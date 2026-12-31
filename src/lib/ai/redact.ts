/**
 * Che thông tin cá nhân trước khi gửi nội dung cho dịch vụ AI bên ngoài.
 * Che: số điện thoại, email, số CCCD/CMND/hộ chiếu (dãy 9–12 chữ số liền hoặc có dấu cách/chấm).
 */
export function redact(text: string): string {
  return String(text || "")
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email đã che]")
    .replace(/(\+?84|0)[\s.-]?\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4}\b/g, "[số điện thoại đã che]")
    .replace(/\b\d{3}[\s.]?\d{3}[\s.]?\d{3}([\s.]?\d{3})?\b/g, "[số giấy tờ đã che]");
}