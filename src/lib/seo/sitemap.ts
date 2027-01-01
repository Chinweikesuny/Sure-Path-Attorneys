import { defaultLocale, locales } from "@/i18n/routing";

export type SitemapChangeFrequency =
  | "always"
  | "hourly"
  | "daily"
  | "weekly"
  | "monthly"
  | "yearly"
  | "never";

export type LocalizedPathInput = {
  /** Locale-independent logical path, e.g. "/" or "/insights/my-post". */
  path: string;
  lastModified?: Date | null;
  changeFrequency?: SitemapChangeFrequency;
  priority?: number;
  images?: (string | null | undefined)[];
};

export type SitemapUrlItem = {
  url: string;
  lastModified?: Date;
  changeFrequency?: SitemapChangeFrequency;
  priority?: number;
  alternates: { languages: Record<string, string> };
  images?: string[];
};

/**
 * Static public routes that return 200 with `index, follow` and a self-referencing
 * canonical in every locale. Never list `noindex`, redirecting or nonexistent routes.
 */
export const STATIC_SITEMAP_PATHS: LocalizedPathInput[] = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/practice-areas", changeFrequency: "weekly", priority: 0.9 },
  { path: "/insights", changeFrequency: "daily", priority: 0.9 },
  { path: "/about", changeFrequency: "monthly", priority: 0.8 },
  { path: "/our-people", changeFrequency: "weekly", priority: 0.8 },
  { path: "/reports", changeFrequency: "weekly", priority: 0.8 },
  { path: "/reports/archive", changeFrequency: "monthly", priority: 0.5 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.8 },
  { path: "/careers", changeFrequency: "weekly", priority: 0.7 },
];

function toAbsoluteUrl(origin: string, value: string): string {
  if (/^https?:\/\//i.test(value)) return value;
  return `${origin}${value.startsWith("/") ? "" : "/"}${value}`;
}

function localizedHref(origin: string, locale: string, suffix: string): string {
  return suffix ? `${origin}/${locale}${suffix}` : `${origin}/${locale}`;
}

/**
 * Build sitemap `<url>` entries for every language version of each logical path.
 *
 * Emitting one `<url>` per locale ensures engines that crawl `<loc>` directly
 * (Baidu, Yandex, Naver, Bing, Google) discover `/en`, `/zh` and `/fr` URLs, while
 * `alternates.languages` adds `xhtml:link` hreflang annotations (with `x-default`)
 * for engines that consume them.
 */
export function buildLocalizedSitemapEntries(
  items: LocalizedPathInput[],
  options: {
    origin: string;
    locales?: readonly string[];
    defaultLocale?: string;
  },
): SitemapUrlItem[] {
  const origin = options.origin.replace(/\/+$/, "");
  const allLocales = options.locales ?? locales;
  const defaultLoc = options.defaultLocale ?? defaultLocale;

  const out: SitemapUrlItem[] = [];
  for (const item of items) {
    const trimmed = item.path === "/" ? "" : item.path.replace(/\/+$/, "");
    const suffix = trimmed === "" ? "" : trimmed.startsWith("/") ? trimmed : `/${trimmed}`;

    const languages: Record<string, string> = {};
    for (const locale of allLocales) {
      languages[locale] = localizedHref(origin, locale, suffix);
    }
    languages["x-default"] = localizedHref(origin, defaultLoc, suffix);

    const images = Array.from(
      new Set(
        (item.images ?? [])
          .filter((image): image is string => Boolean(image && image.trim()))
          .map((image) => toAbsoluteUrl(origin, image.trim())),
      ),
    );

    for (const locale of allLocales) {
      const entry: SitemapUrlItem = {
        url: localizedHref(origin, locale, suffix),
        alternates: { languages: { ...languages } },
      };
      if (item.lastModified instanceof Date && !Number.isNaN(item.lastModified.getTime())) {
        entry.lastModified = item.lastModified;
      }
      if (item.changeFrequency) entry.changeFrequency = item.changeFrequency;
      if (typeof item.priority === "number") entry.priority = item.priority;
      if (images.length > 0) entry.images = images;
      out.push(entry);
    }
  }
  return out;
}
