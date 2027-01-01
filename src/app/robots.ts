import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site";

/**
 * Crawler policy for all search engines (Google, Bing, Baidu, Yandex, DuckDuckGo, etc.).
 *
 * Public noindex utility pages (search results, newsletter confirm/unsubscribe,
 * legal notices) are intentionally NOT disallowed here: crawlers must be able to
 * fetch them to read their `<meta name="robots" content="noindex, follow">` tags.
 * Blocking them in robots.txt while linking to them would cause URL-only
 * indexing ("Indexed, though blocked by robots.txt").
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/admin/", "/api/admin"],
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
