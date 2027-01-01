import { JobStatus } from "@prisma/client";
import { cache } from "react";
import { db } from "@/lib/db";

/**
 * Careers / Job query layer (DB-backed).
 *
 * Returns plain, serializable objects for the public career routes. The public
 * surface is strictly PUBLISHED-only: draft, closed and archived jobs are
 * filtered server-side everywhere so no client code can ever reach unpublished
 * content.
 */

/** Canonical public shape for a job on the /careers surfaces. */
export type JobPublic = {
  id: string;
  slug: string;
  title: string;
  department: string | null;
  location: string | null;
  type: string;
  summary: string;
  description: string;
  requirements: string[];
  publishedAt: Date | null;
  seoTitle: string | null;
  seoDescription: string | null;
};

type JobRow = {
  id: string;
  slug: string;
  title: string;
  department: string | null;
  location: string | null;
  type: string;
  summary: string;
  description: string;
  requirements: string[];
  publishedAt: Date | null;
  seoTitle: string | null;
  seoDescription: string | null;
};

function toPublic(job: JobRow): JobPublic {
  return {
    id: job.id,
    slug: job.slug,
    title: job.title,
    department: job.department,
    location: job.location,
    type: job.type,
    summary: job.summary,
    description: job.description,
    requirements: job.requirements,
    publishedAt: job.publishedAt,
    seoTitle: job.seoTitle,
    seoDescription: job.seoDescription,
  };
}

/** Ordering: most recently published first. */
const ORDER_PUBLISHED = [
  { publishedAt: "desc" as const },
  { createdAt: "desc" as const },
];

const jobSelect = {
  id: true,
  slug: true,
  title: true,
  department: true,
  location: true,
  type: true,
  summary: true,
  description: true,
  requirements: true,
  publishedAt: true,
  seoTitle: true,
  seoDescription: true,
} as const;

/** All published jobs, most-recent first. */
export const getPublishedJobs = cache(async (): Promise<JobPublic[]> => {
  const jobs = await db.job.findMany({
    where: { status: JobStatus.PUBLISHED },
    orderBy: ORDER_PUBLISHED,
    select: jobSelect,
  });
  return jobs.map(toPublic);
});

/** A single published job by slug, or null. */
export const getPublishedJob = cache(async (slug: string): Promise<JobPublic | null> => {
  const job = await db.job.findFirst({
    where: { slug, status: JobStatus.PUBLISHED },
    select: jobSelect,
  });
  return job ? toPublic(job) : null;
});

/** Used by the sitemap — only PUBLISHED jobs. */
export async function getPublishedJobSlugs(): Promise<
  { slug: string; publishedAt: Date | null; updatedAt: Date }[]
> {
  const jobs = await db.job.findMany({
    where: { status: JobStatus.PUBLISHED },
    orderBy: ORDER_PUBLISHED,
    select: { slug: true, publishedAt: true, updatedAt: true },
  });
  return jobs;
}
