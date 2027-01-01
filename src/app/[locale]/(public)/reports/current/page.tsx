import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { buildLocalizedMetadata, NOINDEX_ROBOTS } from "@/lib/seo";
import { getCurrentReport } from "@/lib/queries/reports";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  const report = await getCurrentReport();
  if (!report) return { title: t("currentReportTitle"), robots: { ...NOINDEX_ROBOTS }, alternates: { canonical: null } };
  return buildLocalizedMetadata({
    title: report.seoTitle ?? report.title,
    description: report.seoDescription ?? report.summary,
    path: `/reports/${report.slug}`,
    ogImage: report.coverUrl,
    locale,
  });
}

/**
 * /reports/current is an alias that resolves the firm's current published
 * edition (determinate rule: greatest publishedAt). It redirects to that
 * edition's canonical slug so there is exactly one URL per report for SEO.
 */
export default async function CurrentReportPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const current = await getCurrentReport();
  if (!current) notFound();
  redirect({ href: `/reports/${current.slug}`, locale });
}