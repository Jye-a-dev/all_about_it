import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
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
