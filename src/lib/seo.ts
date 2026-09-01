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
  authors?: string[];
};

/**
 * Builds consistent, SEO-optimised metadata for every page. Centralises Open
 * Graph, description and canonical URL construction so pages stay uniform.
 */
export function buildMetadata({
  title,
  description = siteConfig.description,
  path = "/",
  noSuffix = false,
  type = "website",
  publishedTime,
  authors,
}: SeoArgs = {}): Metadata {
  const fullTitle = noSuffix || !title ? title : `${title} | ${siteConfig.name}`;
  const url = new URL(path, siteConfig.url);

  return {
    title: fullTitle,
    description,
    alternates: {
      canonical: url.toString(),
    },
    openGraph: {
      title: fullTitle ?? siteConfig.name,
      description,
      url: url.toString(),
      siteName: siteConfig.name,
      locale: siteConfig.locale,
      type,
      ...(publishedTime ? { publishedTime } : {}),
      ...(authors?.length ? { authors } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle ?? siteConfig.name,
      description,
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}
