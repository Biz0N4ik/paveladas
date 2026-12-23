import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["@electric-sql/pglite", "postgres"],
  // Личные материалы не должны попасть в сборку, даже если лежат рядом
  outputFileTracingExcludes: { "/**": ["./private/**", "./.data/**", "./demo/**"] },
  experimental: {
    serverActions: {
      bodySizeLimit: "4.5mb",
      allowedOrigins: process.env.PORTAL_ALLOWED_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean),
    },
  },
};
export default config;
