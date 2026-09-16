import createMiddleware from "next-intl/middleware";
import { NextRequest, NextResponse } from "next/server";
import { storagePublicBaseUrl } from "@/lib/media/image-src";
import { routing } from "@/i18n/routing";

/**
 * Combined proxy: locale detection (next-intl) + CSP/headers (Phase 18).
 *
 * next-intl's `createMiddleware` handles locale detection, routing and
 * redirects. We compose it with the existing CSP nonce logic so every request
 * gets both locale resolution and proper security headers.
 *
 * `src/proxy.ts` is the Next.js 16 proxy-entry convention (the successor to
 * `middleware.ts`), so the exported function is named `proxy`.
 */

const IS_DEV = process.env.NODE_ENV === "development";

const ACCESS_CONTROL_BLOCK = "camera=(), microphone=(), geolocation=()";

const BASE_SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "DENY",
  "Permissions-Policy": ACCESS_CONTROL_BLOCK,
};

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
  return origin.startsWith("https://") ? "upgrade-insecure-requests;" : "";
}

function buildStrictCsp(nonce: string): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${IS_DEV ? " 'unsafe-eval'" : ""}`,
    `style-src 'self'${IS_DEV ? " 'unsafe-inline'" : ` 'nonce-${nonce}'`}`,
    `img-src ${imageSrcDirective()}`,
    "font-src 'self' https://fonts.gstatic.com",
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

function buildAdminCsp(): string {
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${IS_DEV ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${imageSrcDirective()}`,
    "font-src 'self' https://fonts.gstatic.com",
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

const handleI18nRouting = createMiddleware(routing);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // API routes: security headers only, no locale routing.
  if (pathname.startsWith("/api")) {
    const apiRes = NextResponse.next();
    for (const [key, value] of Object.entries(BASE_SECURITY_HEADERS)) {
      apiRes.headers.set(key, value);
    }
    return apiRes;
  }

  // Admin routes: skip i18n entirely — admin lives at /admin (no locale prefix),
  // relaxed CSP, no nonce.
  if (pathname.startsWith("/admin") || /^\/(en|zh|fr)\/admin/.test(pathname)) {
    const response = NextResponse.next();
    const csp = buildAdminCsp();
    response.headers.set("Content-Security-Policy", csp);
    for (const [key, value] of Object.entries(BASE_SECURITY_HEADERS)) {
      response.headers.set(key, value);
    }
    return response;
  }

  // Run locale detection + routing first.
  const i18nResponse = handleI18nRouting(request);

  // Public routes: strict nonce-based CSP.
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const csp = buildStrictCsp(nonce);

  // Locale redirects: return the i18n response directly (e.g. / -> /en).
  if (i18nResponse instanceof NextResponse && i18nResponse.status >= 300 && i18nResponse.status < 400) {
    return i18nResponse;
  }

  // Rebuild the response with the nonce + locale in the downstream request
  // headers. next-intl's `createMiddleware` sets X-NEXT-INTL-LOCALE on the
  // request headers of its pass-through NextResponse.next(); we can't mutate
  // those in place, so we re-derive the locale from the path prefix (with
  // localePrefix "always" the locale is always the first segment) and set it
  // explicitly alongside the nonce.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);
  const localeSegment = pathname.split("/")[1];
  if (localeSegment && ["en", "zh", "fr"].includes(localeSegment)) {
    requestHeaders.set("X-NEXT-INTL-LOCALE", localeSegment);
  }

  const response = NextResponse.next({ request: { headers: requestHeaders } });

  // Preserve the i18n response's headers (e.g. the Link header with alternate
  // hreflang values emitted by next-intl middleware).
  if (i18nResponse instanceof NextResponse) {
    for (const [key, value] of i18nResponse.headers.entries()) {
      response.headers.set(key, value);
    }
  }

  for (const [key, value] of Object.entries(BASE_SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  response.headers.set("Content-Security-Policy", csp);

  return response;
}

export const config = {
  matcher: [
    {
      // Skip static assets, API routes, internal Next.js paths, and the
      // locale-agnostic root metadata files (sitemap.xml/robots.txt live at
      // the app root, outside the [locale] tree).
      source: "/((?!_next/static|_next/image|favicon.ico|api|sitemap.xml|robots.txt).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
