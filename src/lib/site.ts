/**
 * Central site configuration for the public website.
 *
 * Values here drive the global metadata, header navigation and footer.
 * They are a single source of truth so the admin theme/content settings can
 * eventually override them without touching components.
 *
 * NOTE: Anything marked  [[PLACEHOLDER]] is not yet confirmed and must be
 * replaced with the firm's real details before launch.
 */

/**
 * Resolve the canonical public origin (never trailing-slashed) for canonical
 * links, hreflang, Open Graph, JSON-LD, robots.txt and sitemap.xml.
 *
 * Order of preference:
 *  1. NEXT_PUBLIC_SITE_URL (explicit operator configuration).
 *  2. VERCEL_PROJECT_PRODUCTION_URL (stable production domain on Vercel, so
 *     preview deployments never emit preview origins in canonical/hreflang).
 *  3. VERCEL_URL (fallback deployment origin).
 *  4. Placeholder origin (local dev default; rejected by production env checks).
 */
export function resolveSiteUrl(env: Record<string, string | undefined> = process.env): string {
  const withHttps = (value?: string) =>
    value?.trim() ? value.trim().replace(/^https?:\/\//i, "") : undefined;
  const candidates = [
    env.NEXT_PUBLIC_SITE_URL,
    withHttps(env.VERCEL_PROJECT_PRODUCTION_URL)
      ? `https://${withHttps(env.VERCEL_PROJECT_PRODUCTION_URL)}`
      : undefined,
    withHttps(env.VERCEL_URL)
      ? `https://${withHttps(env.VERCEL_URL)}`
      : undefined,
  ];

  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (!trimmed) continue;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      continue;
    }
  }
  return "https://surepathattorneys.example";
}

export const siteConfig = {
  name: "Sure Path Attorneys",
  legalName: "Sure Path Attorneys",
  tagline: "Commercial, Dispute Resolution & Advisory",
  description:
    "Sure Path Attorneys is a full-service Nigerian law firm delivering precise, commercially-minded legal counsel and advocacy. Sophisticated advice, institutional discipline and a clear path forward.",
  // Canonical origin (normalized without a trailing slash).
  url: resolveSiteUrl(),
  locale: "en_NG",
  businessHours: "8:00am – 5:00pm, Monday to Friday", // [[PLACEHOLDER]]
  contact: {
    address: {
      line1: "No 10 Zambezi Crescent", // [[PLACEHOLDER]]
      line2: "Adjacent INEC Headquarters, Maitama", // [[PLACEHOLDER]]
      line3: "FCT, Abuja", // [[PLACEHOLDER]]
    },
    phones: ["+234 803 957 7007", "+234 815 620 7798"], // [[PLACEHOLDER]]
    email: "info@surepathattorneys.example", // [[PLACEHOLDER]]
    careersEmail: "careers@surepathattorneys.example", // [[PLACEHOLDER]]
  },
  social: {
    // Each entry is rendered only when `confirmed` is true (i.e. a real URL
    // has been provided). All are placeholders for now.
    linkedin: { url: "", confirmed: false },
    x: { url: "", confirmed: false },
    instagram: { url: "", confirmed: false },
    facebook: { url: "", confirmed: false },
  },
  legalDisclaimer:
    "The content of this website is provided for general information only and does not constitute legal advice. It is not intended to create a lawyer–client relationship. You should obtain legal advice on your specific circumstances.",
} as const;

export type NavChild = {
  /** next-intl key resolved under the `nav` namespace. */
  labelKey: string;
  /** next-intl key resolved under the `nav` namespace (mega-menu blurb). */
  descriptionKey?: string;
  href: string;
};

export type NavItem = {
  /** next-intl key resolved under the `nav` namespace. */
  labelKey: string;
  href: string;
  children?: NavChild[];
};

/**
 * Primary navigation (public website).
 *
 * Label text is fetched at render time via `useTranslations("nav")` using
 * `labelKey`/`descriptionKey`; hrefs are locale-prefixed by the next-intl
 * `<Link>`. The structure here remains the single source of truth.
 */
export const nav: NavItem[] = [
  { labelKey: "home", href: "/" },
  { labelKey: "about", href: "/about" },
  { labelKey: "ourPeople", href: "/our-people" },
  { labelKey: "practiceAreas", href: "/practice-areas" },
  {
    labelKey: "insights",
    href: "/insights",
    children: [
      { labelKey: "articles", descriptionKey: "articlesDescription", href: "/insights" },
      {
        labelKey: "monthlyInsightReport",
        descriptionKey: "monthlyReportDescription",
        href: "/reports",
      },
    ],
  },
  { labelKey: "careers", href: "/careers" },
  { labelKey: "contact", href: "/contact" },
  { labelKey: "search", href: "/search" },
];
