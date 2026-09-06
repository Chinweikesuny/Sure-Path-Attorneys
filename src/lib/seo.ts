import type { Metadata } from "next";
import { siteConfig } from "./site";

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
  const composed = noSuffix || !title ? title : `${title} | ${siteConfig.name}`;
  const url = new URL(path, siteConfig.url);

  return {
    title: !title ? undefined : noSuffix ? { absolute: title } : title,
    description,
    alternates: {
      canonical: url.toString(),
    },
    openGraph: {
      title: composed ?? siteConfig.name,
      description,
      url: url.toString(),
      siteName: siteConfig.name,
      locale: siteConfig.locale,
      type,
      ...(ogImage ? { images: [{ url: ogImage, width: 1200, height: 630, alt: title ?? siteConfig.name }] } : {}),
      ...(publishedTime ? { publishedTime } : {}),
      ...(modifiedTime ? { modifiedTime } : {}),
      ...(authors?.length ? { authors } : {}),
    },
    twitter: {
      card: ogImage ? "summary_large_image" : "summary",
      title: composed ?? siteConfig.name,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
    robots: {
      index: noindex ? false : true,
      follow: true,
    },
  };
}
