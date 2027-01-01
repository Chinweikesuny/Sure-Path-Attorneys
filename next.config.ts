import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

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
 * by `src/middleware.ts` (nonce-based for the public site). Identical values,
 * so the middleware's later application is idempotent. */
const securityHeaders: { key: string; value: string }[] = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const baseConfig: NextConfig = {
  // Next's default HTML-limited bot list (Bing, Baidu, Yandex, Sogou, DuckDuckGo,
  // Naver, Slurp, social preview bots) plus Seznam and Exabot, so their metadata
  // tags are rendered directly inside the initial HTML <head>. Googlebot and
  // Naver/Yeti are handled appropriately (Googlebot reads streamed metadata).
  htmlLimitedBots:
    /[\w-]-Google|Google-[\w-]|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|SeznamBot|Exabot/i,
  experimental: {
    serverActions: {
      bodySizeLimit: "20mb",
    },
  },
  images: {
    remotePatterns: storageRemotePatterns,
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

export default withNextIntl(baseConfig);
