import type { Metadata } from "next";
import { siteConfig } from "./site";
import { locales as routingLocales, defaultLocale } from "@/i18n/routing";

type SeoArgs = {
  title?: string;
  description?: string;
  path?: string;
  /** Set to true to omit the firm name suffix in the <title>. */
  noSuffix?: boolean;
  type?: "website" | "article";
  publishedTime?: string;
  /** Phase 8 — article `dateModified` (article Open Graph). */
  modifiedTime?: string;
  authors?: string[];
  /** Image URL for Open Graph / summary social cards. */
  ogImage?: string | null;
  /**
   * Set true for utility pages that must not be indexed (legal statements,
   * search results, confirmation/unsubscribe flows). Emits noindex with
   * follow, keeping canonical links intact.
   */
  noindex?: boolean;
};

/** Open Graph locale tags (Facebook/search standard language_TERRITORY format). */
export const OG_LOCALES: Record<string, string> = {
  en: "en_NG",
  zh: "zh_CN",
  fr: "fr_FR",
};

export function ogLocaleFor(locale: string): string {
  return OG_LOCALES[locale] ?? siteConfig.locale;
}

const DEFAULT_OG_IMAGE = "/logo.png";
const DEFAULT_OG_WIDTH = 1254;
const DEFAULT_OG_HEIGHT = 1254;

export type RobotsDirectives = {
  index: boolean;
  follow: boolean;
  "max-image-preview"?: "none" | "standard" | "large";
  "max-snippet"?: number;
  "max-video-preview"?: number;
};

/** Directives that maximise rich result / image preview eligibility in Google, Bing, etc. */
export const INDEXABLE_ROBOTS: RobotsDirectives = {
  index: true,
  follow: true,
  "max-image-preview": "large",
  "max-snippet": -1,
  "max-video-preview": -1,
};

export const NOINDEX_ROBOTS: RobotsDirectives = {
  index: false,
  follow: true,
};

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Strip a trailing " — Sure Path Attorneys" / " | Sure Path Attorneys" brand
 * suffix from translated titles so the root layout's `%s | <firm>` template
 * never produces "About - Sure Path Attorneys | Sure Path Attorneys".
 */
export function stripBrandSuffix(title: string): string {
  const brands = [siteConfig.name, siteConfig.legalName]
    .filter(Boolean)
    .map(escapeRegExp)
    .join("|");
  const pattern = new RegExp(`\\s*[-–—|:]\\s*(?:${brands})\\s*$`, "i");
  const stripped = title.replace(pattern, "").trim();
  return stripped || title.trim();
}

function toAbsolute(pathOrUrl: string): string {
  return new URL(pathOrUrl, siteConfig.url).toString();
}

/**
 * Optional search-engine ownership verification meta tags, driven by env vars.
 * Returns `undefined` when none are set so no empty `<meta>` tags are emitted.
 */
export function verificationFromEnv(
  env: Record<string, string | undefined> = process.env,
): Metadata["verification"] {
  const verification: NonNullable<Metadata["verification"]> = {};
  const google = env.GOOGLE_SITE_VERIFICATION?.trim();
  const yandex = env.YANDEX_SITE_VERIFICATION?.trim();
  const bing = env.BING_SITE_VERIFICATION?.trim();
  const baidu = env.BAIDU_SITE_VERIFICATION?.trim();

  if (google) verification.google = google;
  if (yandex) verification.yandex = yandex;

  const other: Record<string, string> = {};
  if (bing) other["msvalidate.01"] = bing;
  if (baidu) other["baidu-site-verification"] = baidu;
  if (Object.keys(other).length > 0) verification.other = other;

  return Object.keys(verification).length > 0 ? verification : undefined;
}

/**
 * Builds consistent, SEO-optimised metadata for every page. Centralises Open
 * Graph, description and canonical URL construction so pages stay uniform.
 *
 * The returned `<title>` is deliberately an unsuffixed string: the root layout
 * owns the `%s | <firm name>` template so the (settings-driven) suffix is
 * appended exactly once. Open Graph / Twitter titles keep their own suffix
 * because those tags are not templated by Next.js.
 */
export function buildMetadata({
  title,
  description = siteConfig.description,
  path = "/",
  noSuffix = false,
  type = "website",
  publishedTime,
  modifiedTime,
  authors,
  ogImage,
  noindex = false,
}: SeoArgs = {}): Metadata {
  const cleanTitle = title ? stripBrandSuffix(title) : undefined;
  const composed = noSuffix || !cleanTitle ? cleanTitle : `${cleanTitle} | ${siteConfig.name}`;
  const url = new URL(path, siteConfig.url).toString();

  const hasCustomImage = Boolean(ogImage);
  const imageUrl = ogImage ? toAbsolute(ogImage) : toAbsolute(DEFAULT_OG_IMAGE);
  const images = [
    hasCustomImage
      ? { url: imageUrl, width: 1200, height: 630, alt: cleanTitle ?? siteConfig.name }
      : { url: imageUrl, width: DEFAULT_OG_WIDTH, height: DEFAULT_OG_HEIGHT, alt: siteConfig.name },
  ];

  return {
    title: !cleanTitle ? undefined : noSuffix ? { absolute: cleanTitle } : cleanTitle,
    description,
    alternates: {
      canonical: url,
    },
    icons: {
      icon: [{ url: "/logo.png", type: "image/png", sizes: "1254x1254" }],
      apple: [{ url: "/logo.png", sizes: "1254x1254" }],
    },
    openGraph: {
      title: composed ?? siteConfig.name,
      description,
      url,
      siteName: siteConfig.name,
      locale: siteConfig.locale,
      type,
      images,
      ...(publishedTime ? { publishedTime } : {}),
      ...(modifiedTime ? { modifiedTime } : {}),
      ...(authors?.length ? { authors } : {}),
    },
    twitter: {
      card: hasCustomImage ? "summary_large_image" : "summary",
      title: composed ?? siteConfig.name,
      description,
      images: [imageUrl],
    },
    robots: noindex ? { ...NOINDEX_ROBOTS } : { ...INDEXABLE_ROBOTS },
  };
}

/**
 * Locale-aware metadata: prefixed canonical + hreflang alternates for every
 * configured locale, composed on top of `buildMetadata`. Page metadata always
 * overrides the root layout's alternates, so every localized page must emit its
 * own canonical/hreflang set.
 */
export function buildLocalizedMetadata({
  locale,
  ...args
}: SeoArgs & { locale: string }): Metadata {
  const path = args.path ?? "/";
  const meta = buildMetadata(args);

  const prefixed = (l: string) =>
    new URL(path === "/" ? `/${l}` : `/${l}${path.startsWith("/") ? path : `/${path}`}`, siteConfig.url);

  const languages = Object.fromEntries(
    routingLocales.map((l) => [l, prefixed(l).toString()]),
  ) as Record<string, string> & { "x-default": string };
  languages["x-default"] = prefixed(defaultLocale).toString();

  const alternateLocale = routingLocales
    .filter((l) => l !== locale)
    .map((l) => ogLocaleFor(l));

  return {
    ...meta,
    alternates: {
      ...meta.alternates,
      canonical: prefixed(locale).toString(),
      languages,
    },
    openGraph: {
      ...meta.openGraph,
      url: prefixed(locale).toString(),
      locale: ogLocaleFor(locale),
      ...(alternateLocale.length > 0 ? { alternateLocale } : {}),
    },
  };
}
