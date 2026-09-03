import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { buildMetadata } from "@/lib/seo";
import { getCurrentReport } from "@/lib/queries/reports";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const report = await getCurrentReport();
  if (!report) return buildMetadata({ title: "Current Report", path: "/reports/current" });
  return buildMetadata({
    title: report.seoTitle ?? report.title,
    description: report.seoDescription ?? report.summary,
    path: `/reports/${report.slug}`,
    ogImage: report.coverUrl,
  });
}

/**
 * /reports/current is an alias that resolves the firm's current published
 * edition (determinate rule: greatest publishedAt). It redirects to that
 * edition's canonical slug so there is exactly one URL per report for SEO.
 */
export default async function CurrentReportPage() {
  const current = await getCurrentReport();
  if (!current) notFound();
  redirect(`/reports/${current.slug}`);
}
