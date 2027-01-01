import { PublishStatus } from "@prisma/client";
import { cache } from "react";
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
  /** Phase 8 — premium gated-download edition. */
  isPremium: boolean;
  /** Phase 8 — whether a Media-backed private PDF exists (drives the gated CTA). */
  hasPdfMedia: boolean;
  /** Phase 8 — byline (nullable; older reports have no author). */
  author: { name: string; position: string } | null;
  issueDate: Date | null;
  issueNumber: number | null;
  updatedAt: Date;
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
  isPremium: boolean;
  pdfMediaId: string | null;
  author: { name: string; position: string } | null;
  issueDate: Date | null;
  issueNumber: number | null;
  updatedAt: Date;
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
    isPremium: report.isPremium,
    hasPdfMedia: Boolean(report.pdfMediaId),
    author: report.author,
    issueDate: report.issueDate,
    issueNumber: report.issueNumber,
    updatedAt: report.updatedAt,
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
  isPremium: true,
  pdfMediaId: true,
  author: { select: { name: true, position: true } },
  issueDate: true,
  issueNumber: true,
  updatedAt: true,
} as const;

/**
 * The current published edition — the PUBLISHED report with the greatest
 * publishedAt (determinate tie-breaks). Returns null when nothing is published.
 */
export const getCurrentReport = cache(async (): Promise<ReportPublic | null> => {
  const report = await db.monthlyReport.findFirst({
    where: { status: PublishStatus.PUBLISHED },
    orderBy: ORDER_PUBLISHED_DESC,
    select: reportSelect,
  });
  return report ? toPublic(report) : null;
});

/** All published reports, current-first, for the landing + archive surfaces. */
export const getPublishedReports = cache(async (): Promise<ReportPublic[]> => {
  const reports = await db.monthlyReport.findMany({
    where: { status: PublishStatus.PUBLISHED },
    orderBy: ORDER_PUBLISHED_DESC,
    select: reportSelect,
  });
  return reports.map(toPublic);
});

/** All published reports except the current edition, oldest-first (archive). */
export const getPreviousReports = cache(async (): Promise<ReportPublic[]> => {
  const [current, reports] = await Promise.all([
    getCurrentReport(),
    db.monthlyReport.findMany({
      where: { status: PublishStatus.PUBLISHED },
      orderBy: ORDER_PUBLISHED_ASC,
      select: reportSelect,
    }),
  ]);
  if (!current) return [];
  return reports.map(toPublic).filter((report) => report.id !== current.id);
});

/** A single published report by slug, or null. */
export const getPublishedReport = cache(
  async (slug: string): Promise<ReportPublic | null> => {
    const report = await db.monthlyReport.findFirst({
      where: { slug, status: PublishStatus.PUBLISHED },
      select: reportSelect,
    });
    return report ? toPublic(report) : null;
  },
);

/** Used by the sitemap — only ever PUBLISHED reports. */
export async function getPublishedReportSlugs(): Promise<
  { slug: string; publishedAt: Date | null; updatedAt: Date }[]
> {
  const reports = await db.monthlyReport.findMany({
    where: { status: PublishStatus.PUBLISHED },
    orderBy: ORDER_PUBLISHED_DESC,
    select: { slug: true, publishedAt: true, updatedAt: true },
  });
  return reports;
}
