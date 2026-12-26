import type { NextConfig } from "next";

// Sent with every response, API routes included; frame-ancestors stops clickjacking.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
];

// `npm run type-check` (scripts/type-check.mjs) generates the route types into an output and a
// tsconfig of its own, so it never reads or writes what `next dev` (.next/dev) or `next build` (.next/types) left.
const typeCheck = process.env.OSAAN_TYPE_CHECK === "true"
  ? { distDir: ".next/typecheck", typescript: { tsconfigPath: "tsconfig.typecheck.json" } }
  : {};

const nextConfig: NextConfig = {
  ...typeCheck,
  // Next drops the whole chunk crossing this cap. Leave room for the proxy to see the overflow.
  experimental: { proxyClientMaxBodySize: 200_000 },
  output: "standalone",
  poweredByHeader: false,
  // `next dev` would otherwise write an AGENTS.md into the worktree; CLAUDE.md is ours.
  agentRules: false,
  // `next dev`'s badge would cover the bottom bar's first link on a phone.
  devIndicators: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
