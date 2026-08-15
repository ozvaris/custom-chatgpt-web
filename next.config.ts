import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["chatgpt.test"],
  experimental: {
    proxyClientMaxBodySize: "50mb",
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
