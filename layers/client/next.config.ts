import type { NextConfig } from "next";
import { buildSecurityHeaders } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  compiler: {
    removeConsole: process.env.NODE_ENV === "production",
  },
  experimental: {
    proxyTimeout: 180000,
  },
  async redirects() {
    return [
      {
        source: "/learn/skill-tree",
        destination: "/programing_language",
        permanent: true,
      },
    ];
  },
  async headers() {
    const isDev = process.env.NODE_ENV !== "production";
    return [
      {
        source: "/(.*)",
        headers: buildSecurityHeaders(isDev),
      },
    ];
  },
  async rewrites() {
    const serverInternalUrl = process.env.SERVER_INTERNAL_URL?.trim();
    if (!serverInternalUrl) {
      return [];
    }
    return [
      {
        source: "/api/:path*",
        destination: `${serverInternalUrl.replace(/\/+$/, "")}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
