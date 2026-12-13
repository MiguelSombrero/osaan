import type { NextConfig } from "next";

// Sent with every response, API routes included; frame-ancestors stops clickjacking.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
];

const nextConfig: NextConfig = {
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
