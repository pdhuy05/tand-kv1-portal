import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["exceljs", "mongoose"],
  allowedDevOrigins: ["192.168.1.111"],
};

export default nextConfig;