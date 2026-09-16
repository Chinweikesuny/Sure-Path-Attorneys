import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/api/admin",
        // Locale-prefixed public routes that must never be indexed.
        "/*/newsletter/confirm",
        "/*/newsletter/unsubscribe",
        "/*/search",
        // Admin auth flows (defense-in-depth; /admin already covered).
        "/en/admin",
        "/zh/admin",
        "/fr/admin",
      ],
    },
    sitemap: `${siteConfig.url.replace(/\/$/, "")}/sitemap.xml`,
  };
}