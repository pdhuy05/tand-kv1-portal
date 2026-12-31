type QR = { addData(data: string): void; make(): void; getModuleCount(): number; isDark(row: number, col: number): boolean };
declare const qrcode: (typeNumber: number, level: "L" | "M" | "Q" | "H") => QR;
export default qrcode;