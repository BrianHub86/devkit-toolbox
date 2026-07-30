import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  images: {
    unoptimized: true,
  },
  // The static EdgeOne build does not include the Cloudflare-only db/worker code.
  typescript: {
    ignoreBuildErrors: true,
  },
};

export default nextConfig;
