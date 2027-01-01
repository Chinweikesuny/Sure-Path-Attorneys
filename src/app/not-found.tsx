import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { index: false, follow: true },
};

/**
 * Global not-found (Next 16 global-not-found convention).
 *
 * Rendered for requests that match no routable segment — e.g. an unknown
 * locale prefix or a path outside the public and admin routes. The public
 * `[locale]/(public)/not-found.tsx` handles within-locale 404s with the full
 * public chrome; this is the standalone fallback.
 *
 * Note: this file renders outside the `[locale]` tree, so it cannot use
 * next-intl's locale-aware `Link` (no intl context here). A plain link to the
 * default locale root is used instead.
 */
export default function GlobalNotFound() {
  return (
    <html lang="en" data-locale="en">
      <body>
        <div style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "system-ui, sans-serif" }}>
          <div style={{ textAlign: "center", padding: "2rem" }}>
            <p style={{ textTransform: "uppercase", letterSpacing: "0.18em", fontSize: "0.8125rem", color: "#8f6b2c", fontWeight: 600 }}>Error 404</p>
            <h1 style={{ fontSize: "2rem", margin: "0.5rem 0", color: "#17233a" }}>This page could not be found.</h1>
            <Link href="/en" style={{ color: "#8f6b2c", textDecoration: "underline", textUnderlineOffset: 3 }}>
              Return home
            </Link>
          </div>
        </div>
      </body>
    </html>
  );
}