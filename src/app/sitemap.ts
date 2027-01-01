import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site";
import {
  getPublishedArticleSlugs,
  getPublishedCategories,
} from "@/lib/queries/insights";
import { getPublishedReportSlugs } from "@/lib/queries/reports";
import { getPublishedPracticeAreaSlugs } from "@/lib/queries/practice-areas";
import { getPublishedJobSlugs } from "@/lib/queries/careers";
import { getPublishedTeamSlugs } from "@/lib/queries/team";
import {
  STATIC_SITEMAP_PATHS,
  buildLocalizedSitemapEntries,
  type LocalizedPathInput,
} from "@/lib/seo/sitemap";

// Always evaluate at request time so new/edited content is reflected immediately
// (Next caches sitemap.ts at build time by default, and Prisma is not a Request API).
export const dynamic = "force-dynamic";

async function loadDynamicPaths(): Promise<LocalizedPathInput[]> {
  const [practiceAreas, team, articles, categories, reports, jobs] = await Promise.all([
    getPublishedPracticeAreaSlugs(),
    getPublishedTeamSlugs(),
    getPublishedArticleSlugs(),
    getPublishedCategories(),
    getPublishedReportSlugs(),
    getPublishedJobSlugs(),
  ]);

  const items: LocalizedPathInput[] = [];

  for (const area of practiceAreas) {
    items.push({
      path: `/practice-areas/${area.slug}`,
      lastModified: area.updatedAt,
      changeFrequency: "monthly",
      priority: 0.8,
    });
  }

  for (const member of team) {
    items.push({
      path: `/our-people/${member.slug}`,
      lastModified: member.updatedAt,
      changeFrequency: "monthly",
      priority: 0.6,
    });
  }

  for (const article of articles) {
    items.push({
      path: `/insights/${article.slug}`,
      lastModified: article.updatedAt ?? article.publishedAt,
      changeFrequency: "weekly",
      priority: 0.8,
      images: article.coverUrl ? [article.coverUrl] : undefined,
    });
  }

  for (const category of categories) {
    items.push({
      path: `/insights/category/${category.slug}`,
      changeFrequency: "monthly",
      priority: 0.5,
    });
  }

  for (const report of reports) {
    items.push({
      path: `/reports/${report.slug}`,
      lastModified: report.updatedAt ?? report.publishedAt,
      changeFrequency: "monthly",
      priority: 0.7,
    });
  }

  for (const job of jobs) {
    items.push({
      path: `/careers/${job.slug}`,
      lastModified: job.updatedAt ?? job.publishedAt,
      changeFrequency: "weekly",
      priority: 0.6,
    });
  }

  return items;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  let dynamicPaths: LocalizedPathInput[] = [];
  try {
    dynamicPaths = await loadDynamicPaths();
  } catch (error) {
    // Keep static public pages discoverable even if the database is temporarily unreachable.
    console.error("[sitemap] Failed to load dynamic entries:", error);
  }

  const entries = buildLocalizedSitemapEntries([...STATIC_SITEMAP_PATHS, ...dynamicPaths], {
    origin: siteConfig.url,
  });

  return entries.map((entry) => ({
    url: entry.url,
    lastModified: entry.lastModified,
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
    alternates: entry.alternates,
    ...(entry.images ? { images: entry.images } : {}),
  }));
}
