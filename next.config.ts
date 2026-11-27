import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: __dirname,
  serverExternalPackages: ["@electric-sql/pglite", "pg", "bcryptjs"],
  outputFileTracingIncludes: {
    "/**": ["./db/**/*"],
  },
  eslint: { ignoreDuringBuilds: true },
};

export default nextConfig;
