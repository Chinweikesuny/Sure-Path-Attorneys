import { defineRouting } from "next-intl/routing";

export const locales = ["en", "zh", "fr"] as const;
export type Locale = (typeof locales)[number];

export const defaultLocale: Locale = "en";

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: "always",
  // HTML <link rel="alternate" hreflang> and sitemap xhtml:link tags are the single
  // source of truth. next-intl's HTTP Link header points x-default at an unprefixed
  // redirect URL (e.g. /about instead of /en/about), conflicting with HTML tags.
  alternateLinks: false,
});
