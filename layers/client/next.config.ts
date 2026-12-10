import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  productionBrowserSourceMaps: false,
  compiler: {
    removeConsole: process.env.NODE_ENV === "production",
  },
  experimental: {
    proxyTimeout: 180000,
  },
  async rewrites() {
    const serverInternalUrl =
      process.env.SERVER_INTERNAL_URL || "http://localhost:3000";
    return [
      {
        source: "/api/:path*",
        destination: `${serverInternalUrl}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
