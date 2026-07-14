import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ["@akademikzihin/config", "@akademikzihin/validation"],
};

export default nextConfig;
