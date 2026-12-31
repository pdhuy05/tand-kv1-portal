import mongoose from "mongoose";

const g = globalThis as unknown as { _mongoPromise?: Promise<typeof mongoose> };

/** Kết nối MongoDB, dùng lại kết nối cũ khi hot reload / nhiều request. */
export function connectDB() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("Thiếu biến môi trường MONGODB_URI");
  g._mongoPromise ??= mongoose.connect(uri).catch((e) => {
    g._mongoPromise = undefined;
    throw e;
  });
  return g._mongoPromise;
}