import type { NextConfig } from "next";

/**
 * Media covers may live on the configured public storage host (S3-compatible).
 * Keep that host's `next/image` remote pattern derived from the runtime env, so
 * `<Image>` optimization is enabled exactly when the operator configures it.
 */
const storageBase = (process.env.STORAGE_PUBLIC_BASE_URL ?? "").replace(/\/+$/, "");

const storageRemotePatterns: {
  protocol: "http" | "https";
  hostname: string;
  port?: string;
}[] = (() => {
  if (!storageBase) return [];
  try {
    const url = new URL(storageBase);
    return [
      {
        protocol: (url.protocol.replace(/:$/, "") as "http" | "https") || "https",
        hostname: url.hostname,
        ...(url.port ? { port: url.port } : {}),
      },
    ];
  } catch {
    return [];
  }
})();

/** Defense headers set here as belt-and-braces; the per-request CSP is owned
 * by `src/proxy.ts` (nonce-based for the public site). Identical values, so
 * the proxy's later application is idempotent. */
const securityHeaders: { key: string; value: string }[] = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const nextConfig: NextConfig = {
  experimental: {
    // Public careers applications submit their CV through a Server Action.
    // Next.js defaults Server Action bodies to 1 MB, but the application-level
    // policy allows PDF CVs up to 15 MB. Raise the framework transport limit
    // with a small margin for multipart form overhead; the 15 MB application
    // policy (src/lib/storage/validate.ts) is unchanged and still authoritative.
    serverActions: {
      bodySizeLimit: "20mb",
    },
  },
  images: {
    remotePatterns: storageRemotePatterns,
    // Same-origin storage URLs carry a query string (`/api/storage/public?key=...`).
    // Next 16 matches `localPatterns.search` exactly (no globbing), so `search` must
    // be omitted to permit arbitrary query strings, while `pathname` globs the route.
    // The no-query rule below preserves the default behavior for all other local
    // paths (e.g. `/logo.png`).
    localPatterns: [
      { pathname: "/api/storage/**" },
      { pathname: "/**", search: "" },
    ],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
