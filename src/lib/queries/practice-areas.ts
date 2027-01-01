import { PublishStatus } from "@prisma/client";
import { cache } from "react";
import { db } from "@/lib/db";

/**
 * Practice Areas query layer (DB-backed).
 *
 * Returns plain, serializable objects for the public practice-area surfaces.
 * The public surface is strictly PUBLISHED-only — drafts and archived areas
 * are filtered server-side everywhere so no client code can reach unpublished
 * content (matching the reports/insights invariants).
 *
 * Ordering follows the editorial `order` field, with name as the stable
 * tie-breaker.
 */

export type PracticeAreaPublic = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  description: string;
  services: string[];
  approach: string;
  order: number;
  /** Marks placeholder content that awaits confirmation by the firm. */
  provisional: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  updatedAt: Date;
};

const practiceAreaSelect = {
  id: true,
  slug: true,
  name: true,
  summary: true,
  description: true,
  services: true,
  approach: true,
  order: true,
  provisional: true,
  seoTitle: true,
  seoDescription: true,
  updatedAt: true,
} as const;

function toPublic(row: {
  id: string;
  slug: string;
  name: string;
  summary: string;
  description: string;
  services: string[];
  approach: string;
  order: number;
  provisional: boolean;
  seoTitle: string | null;
  seoDescription: string | null;
  updatedAt: Date;
}): PracticeAreaPublic {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    summary: row.summary,
    description: row.description,
    services: row.services,
    approach: row.approach,
    order: row.order,
    provisional: row.provisional,
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    updatedAt: row.updatedAt,
  };
}

/** All published practice areas, in the editorial display order. */
export const getPublishedPracticeAreas = cache(async (): Promise<PracticeAreaPublic[]> => {
  const rows = await db.practiceArea.findMany({
    where: { status: PublishStatus.PUBLISHED },
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: practiceAreaSelect,
  });
  return rows.map(toPublic);
});

/** A single published practice area by slug, or null. */
export const getPublishedPracticeArea = cache(
  async (slug: string): Promise<PracticeAreaPublic | null> => {
    const row = await db.practiceArea.findFirst({
      where: { slug, status: PublishStatus.PUBLISHED },
      select: practiceAreaSelect,
    });
    return row ? toPublic(row) : null;
  },
);

/** Used by the sitemap — only ever PUBLISHED practice areas. */
export async function getPublishedPracticeAreaSlugs(): Promise<
  { slug: string; updatedAt: Date }[]
> {
  const rows = await db.practiceArea.findMany({
    where: { status: PublishStatus.PUBLISHED },
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: { slug: true, updatedAt: true },
  });
  return rows;
}