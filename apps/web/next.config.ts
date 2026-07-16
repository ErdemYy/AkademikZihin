import type { NextConfig } from "next";

import { buildSecurityHeaders } from "./src/lib/security/headers";

const nextConfig: NextConfig = {
  output: "standalone",
  async headers() {
    return [
      {
        headers: buildSecurityHeaders(
          process.env.NODE_ENV === "production" ? "production" : "development",
        ),
        source: "/:path*",
      },
      {
        headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }],
        source: "/email/:path*",
      },
      {
        headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }],
        source: "/settings/security",
      },
      {
        headers: [{ key: "Cache-Control", value: "private, no-store, max-age=0" }],
        source: "/api/:path*",
      },
    ];
  },
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ["@akademikzihin/config", "@akademikzihin/validation"],
};

export default nextConfig;
