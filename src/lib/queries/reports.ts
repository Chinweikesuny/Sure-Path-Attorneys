import { PublishStatus } from "@prisma/client";
import { db } from "@/lib/db";

/**
 * Monthly Reports query layer (DB-backed).
 *
 * Returns plain, serializable objects for the public report surfaces. The
 * public surface is strictly PUBLISHED-only — drafts and archived editions are
 * filtered server-side everywhere so no client code can reach unpublished
 * content (matching the insights invariant).
 *
 * Current-report rule (determinate, NOT "latest created"): the current edition
 * is the PUBLISHED report with the greatest `publishedAt`; ties are broken by
 * most-recent `createdAt`, then by slug so the result is always stable.
 */

export type ReportPublic = {
  id: string;
  slug: string;
  title: string;
  issueLabel: string;
  summary: string;
  body: string;
  coverUrl: string | null;
  pdfUrl: string | null;
  pdfLabel: string | null;
  publishedAt: Date | null;
  seoTitle: string | null;
  seoDescription: string | null;
};

type ReportRow = {
  id: string;
  slug: string;
  title: string;
  issueLabel: string;
  summary: string;
  body: string;
  coverUrl: string | null;
  pdfUrl: string | null;
  pdfLabel: string | null;
  publishedAt: Date | null;
  seoTitle: string | null;
  seoDescription: string | null;
};

function toPublic(report: ReportRow): ReportPublic {
  return {
    id: report.id,
    slug: report.slug,
    title: report.title,
    issueLabel: report.issueLabel,
    summary: report.summary,
    body: report.body,
    coverUrl: report.coverUrl,
    pdfUrl: report.pdfUrl,
    pdfLabel: report.pdfLabel,
    publishedAt: report.publishedAt,
    seoTitle: report.seoTitle,
    seoDescription: report.seoDescription,
  };
}

/** Ascending publishedAt — the earliest published report comes first. */
const ORDER_PUBLISHED_ASC = [
  { publishedAt: "asc" as const },
  { createdAt: "asc" as const },
  { slug: "asc" as const },
];

/** Descending publishedAt — the most recently published report comes first. */
const ORDER_PUBLISHED_DESC = [
  { publishedAt: "desc" as const },
  { createdAt: "desc" as const },
  { slug: "desc" as const },
];

const reportSelect = {
  id: true,
  slug: true,
  title: true,
  issueLabel: true,
  summary: true,
  body: true,
  coverUrl: true,
  pdfUrl: true,
  pdfLabel: true,
  publishedAt: true,
  seoTitle: true,
  seoDescription: true,
} as const;

/**
 * The current published edition — the PUBLISHED report with the greatest
 * publishedAt (determinate tie-breaks). Returns null when nothing is published.
 */
export async function getCurrentReport(): Promise<ReportPublic | null> {
  const report = await db.monthlyReport.findFirst({
    where: { status: PublishStatus.PUBLISHED },
    orderBy: ORDER_PUBLISHED_DESC,
    select: reportSelect,
  });
  return report ? toPublic(report) : null;
}

/** All published reports, current-first, for the landing + archive surfaces. */
export async function getPublishedReports(): Promise<ReportPublic[]> {
  const reports = await db.monthlyReport.findMany({
    where: { status: PublishStatus.PUBLISHED },
    orderBy: ORDER_PUBLISHED_DESC,
    select: reportSelect,
  });
  return reports.map(toPublic);
}

/** All published reports except the current edition, oldest-first (archive). */
export async function getPreviousReports(): Promise<ReportPublic[]> {
  const [current, reports] = await Promise.all([
    getCurrentReport(),
    db.monthlyReport.findMany({
      where: { status: PublishStatus.PUBLISHED },
      orderBy: ORDER_PUBLISHED_ASC,
      select: reportSelect,
    }),
  ]);
  if (!current) return [];
  return reports.filter((report) => report.id !== current.id);
}

/** A single published report by slug, or null. */
export async function getPublishedReport(slug: string): Promise<ReportPublic | null> {
  const report = await db.monthlyReport.findFirst({
    where: { slug, status: PublishStatus.PUBLISHED },
    select: reportSelect,
  });
  return report ? toPublic(report) : null;
}

/** Used by the sitemap — only ever PUBLISHED reports. */
export async function getPublishedReportSlugs(): Promise<
  { slug: string; publishedAt: Date | null }[]
> {
  const reports = await db.monthlyReport.findMany({
    where: { status: PublishStatus.PUBLISHED },
    orderBy: ORDER_PUBLISHED_DESC,
    select: { slug: true, publishedAt: true },
  });
  return reports;
}
