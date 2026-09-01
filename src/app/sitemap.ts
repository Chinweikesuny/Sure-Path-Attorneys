import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site";
import { practiceAreas } from "@/content/practice-areas";
import { getPublishedTeam } from "@/lib/queries/team";
import { insights, insightCategories } from "@/content/insights";
import { jobs } from "@/content/careers";

/**
 * Data-driven sitemap built from the site's content collections and database
 * so every public route is declared for search engines.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteConfig.url.replace(/\/$/, "");

  const staticRoutes: { path: string; priority: number }[] = [
    { path: "", priority: 1 },
    { path: "/about", priority: 0.7 },
    { path: "/our-people", priority: 0.7 },
    { path: "/practice-areas", priority: 0.8 },
    { path: "/insights", priority: 0.8 },
    { path: "/reports", priority: 0.7 },
    { path: "/reports/current", priority: 0.7 },
    { path: "/reports/archive", priority: 0.5 },
    { path: "/careers", priority: 0.6 },
    { path: "/contact", priority: 0.6 },
  ];

  const team = await getPublishedTeam();

  const contentRoutes: string[] = [
    ...practiceAreas.map((area) => `/practice-areas/${area.slug}`),
    ...team.map((member) => `/our-people/${member.slug}`),
    ...insightCategories.map((category) => `/insights/category/${category}`),
    ...insights.map((insight) => `/insights/${insight.slug}`),
    ...jobs.map((job) => `/careers/${job.slug}`),
  ];

  return [
    ...staticRoutes.map(({ path, priority }) => ({
      url: `${base}${path}`,
      lastModified: new Date(),
      changeFrequency: "weekly" as const,
      priority,
    })),
    ...contentRoutes.map((path) => ({
      url: `${base}${path}`,
      lastModified: new Date(),
      changeFrequency: "monthly" as const,
      priority: 0.5,
    })),
  ];
}
