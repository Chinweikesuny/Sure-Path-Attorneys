import { NextRequest, NextResponse } from "next/server";
import { storagePublicBaseUrl } from "@/lib/media/image-src";

/**
 * Response hardening (Phase 18).
 *
 * Sets per-request, nonce-based strict CSP for the PUBLIC site plus defense
 * headers everywhere. Because nonces require dynamic rendering, the public
 * shell is forced dynamic by `src/app/(public)/layout.tsx`; the admin surface
 * (client-heavy, static sign-in) receives a relaxed-but-restrictive CSP.
 *
 * All security headers are applied here (not in next.config `headers()`) so
 * there is no ordering ambiguity: proxy-set headers are the final value.
 */

const IS_DEV = process.env.NODE_ENV === "development";

const ACCESS_CONTROL_BLOCK = "camera=(), microphone=(), geolocation=()";

const BASE_SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": ACCESS_CONTROL_BLOCK,
};

/** Images may come from same-origin, data/blob (admin previews) and, when
 * configured, the public S3-compatible storage host used for media covers. */
function imageSrcDirective(): string {
  const base = storagePublicBaseUrl();
  if (!base) return "'self' blob: data:";
  try {
    const host = new URL(base).host;
    return `'self' blob: data: https://${host} http://${host}`;
  } catch {
    return "'self' blob: data:";
  }
}

function upgradeDirective(): string {
  const origin = process.env.NEXT_PUBLIC_SITE_URL || "";
  // Only upgrade when the site is actually served over HTTPS. On local HTTP
  // (dev or production smoke) `upgrade-insecure-requests` would rewrite
  // same-origin subresources to https and break the app.
  return origin.startsWith("https://") ? "upgrade-insecure-requests;" : "";
}

/** Strict nonce-based policy for dynamically rendered public pages. */
function buildStrictCsp(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${IS_DEV ? " 'unsafe-eval'" : ""}`,
    `style-src 'self'${IS_DEV ? " 'unsafe-inline'" : ` 'nonce-${nonce}'`}`,
    `img-src ${imageSrcDirective()}`,
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    upgradeDirective(),
  ]
    .filter(Boolean)
    .join("; ");
}

/** Relaxed policy for /admin (supports statically-rendered auth surfaces). */
function buildAdminCsp(): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${IS_DEV ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imageSrcDirective()}`,
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    upgradeDirective(),
  ]
    .filter(Boolean)
    .join("; ");
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api")) {
    const apiRes = NextResponse.next();
    for (const [key, value] of Object.entries(BASE_SECURITY_HEADERS)) {
      apiRes.headers.set(key, value);
    }
    return apiRes;
  }

  const isAdmin = pathname.startsWith("/admin");

  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = isAdmin ? buildAdminCsp() : buildStrictCsp(nonce);
  const cspHeaderKey = "Content-Security-Policy";

  const requestHeaders = new Headers(request.headers);
  if (!isAdmin) requestHeaders.set("x-nonce", nonce);
  requestHeaders.set(cspHeaderKey, csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  for (const [key, value] of Object.entries(BASE_SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  response.headers.set(cspHeaderKey, csp);

  return response;
}

export const config = {
  matcher: [
    /*
     * Run on all pages; skip static assets the browser loads directly and
     * API routes are handled inside the handler. `next-router-prefetch` and
     * RSC prefetch requests are ignored so link-prefetch HTML can keep its
     * cached, nonce-less representation.
     */
    {
      source: "/((?!_next/static|_next/image|favicon.ico).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};