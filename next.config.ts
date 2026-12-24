import type { NextConfig } from "next";
import "./scripts/ranking-catalog.mts";

const nextConfig: NextConfig = {
  // Local SEO comparisons may build beside the existing production snapshot.
  ...(process.env.ALLRANKS_BUILD_DIR ? { distDir: process.env.ALLRANKS_BUILD_DIR } : {}),
  // Pin the root to this folder. A git worktree under .claude/worktrees/ also sees the parent checkout's
  // package-lock.json; Turbopack then roots there, watches this folder's .next/dev/logs, and every browser
  // log it writes triggers a rebuild and a full page reload, in a loop.
  turbopack: { root: import.meta.dirname },
  // Card posters read their fonts and Fluent Emoji images by computed path, which file tracing cannot follow.
  outputFileTracingIncludes: {
    // Stored yearly series (src/lib/ranking-history.ts), read by computed file name.
    "/ranking/\\[id\\]": ["./data/history/*"],
    "/api/ranking-history/\\[id\\]": ["./data/history/*"],
    "/api/ranking-movers/\\[id\\]": ["./data/history/*"],
    "/ranking/\\[id\\]/poster": ["./assets/poster-art/**/*", "./assets/fonts/**/*"],
  },
  async redirects() {
    return [{
      source: "/ranking/rule-of-law-index-2026",
      destination: "/ranking/wjp-rule-of-law-index-2026",
      permanent: true,
    }];
  },
  async headers() {
    return [{
      source: "/api/:path*",
      headers: [{ key: "X-Robots-Tag", value: "noindex" }],
    }, {
      source: "/country/:code",
      // Public deployment snapshots; keep ?page=N server-rendered while caching
      // each URL at Vercel. A separate CDN header outranks Next's private header.
      // Never extend this rule to personalized pages or all application routes.
      headers: [{ key: "Vercel-CDN-Cache-Control", value: "public, s-maxage=86400" }],
    }];
  },
};

export default nextConfig;
