import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site";
import { getPublishedTeam } from "@/lib/queries/team";
import { getPublishedArticles, getPublishedCategories } from "@/lib/queries/insights";
import { getPublishedReportSlugs } from "@/lib/queries/reports";
import { getPublishedJobSlugs } from "@/lib/queries/careers";
import { getPublishedPracticeAreaSlugs } from "@/lib/queries/practice-areas";
import { locales } from "@/i18n/routing";

/**
 * Data-driven sitemap built from the site's content collections and database.
 *
 * Every public route is emitted once per supported locale, prefixed by that
 * locale's segment, so `/sitemap.xml` declares all localized URLs for search
 * engines. Translations of the surrounding chrome exist for all locales; the
 * underlying content (articles, reports, profiles) remains authored in the
 * admin language but is served under every locale's prefix.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteConfig.url.replace(/\/$/, "");

  const staticRoutes: { path: string; priority: number }[] = [
    { path: "/about", priority: 0.7 },
    { path: "/our-people", priority: 0.7 },
    { path: "/practice-areas", priority: 0.8 },
    { path: "/insights", priority: 0.8 },
    { path: "/reports", priority: 0.7 },
    { path: "/reports/archive", priority: 0.5 },
    { path: "/careers", priority: 0.6 },
    { path: "/contact", priority: 0.6 },
  ];

  const team = await getPublishedTeam();
  const articles = await getPublishedArticles();
  const categories = await getPublishedCategories();
  const reports = await getPublishedReportSlugs();
  const careers = await getPublishedJobSlugs();
  const practiceAreas = await getPublishedPracticeAreaSlugs();

  const contentRoutes: { path: string; lastModified?: Date }[] = [
    ...practiceAreas.map((area) => ({ path: `/practice-areas/${area.slug}` })),
    ...team.map((member) => ({ path: `/our-people/${member.slug}` })),
    ...categories.map((category) => ({ path: `/insights/category/${category.slug}` })),
    ...articles.map((article) => ({
      path: `/insights/${article.slug}`,
      lastModified: article.publishedAt ?? undefined,
    })),
    ...reports.map((report) => ({
      path: `/reports/${report.slug}`,
      lastModified: report.publishedAt ?? undefined,
    })),
    ...careers.map((job) => ({
      path: `/careers/${job.slug}`,
      lastModified: job.publishedAt ?? undefined,
    })),
  ];

  const perLocale = (path: string, priority: number, lastModified?: Date) =>
    locales.map((locale) => ({
      url: `${base}/${locale}${path === "/" ? "" : path}`,
      lastModified: lastModified ?? new Date(),
      changeFrequency: priority >= 0.7 ? ("weekly" as const) : ("monthly" as const),
      priority,
    }));

  return [
    // Homepage (each locale root).
    ...locales.map((locale) => ({
      url: `${base}/${locale}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority: 1,
    })),
    ...staticRoutes.flatMap(({ path, priority }) => perLocale(path, priority)),
    ...contentRoutes.flatMap(({ path, lastModified }) =>
      perLocale(path, 0.5, lastModified),
    ),
  ];
}