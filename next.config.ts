import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  // Vercel and Netlify adapters handle Next.js packaging themselves;
  // keep standalone only for Docker / self-host.
  ...(process.env.VERCEL || process.env.NETLIFY ? {} : { output: "standalone" as const }),
  turbopack: {
    root: process.cwd(),
  },
  experimental: {
    turbopackMinify: false,
  },
};

export default nextConfig;
