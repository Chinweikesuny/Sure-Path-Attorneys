import "server-only";
import { db } from "@/lib/db";
import { type Prisma, SubscriberStatus } from "@prisma/client";

/**
 * Admin newsletter query layer (Phase 15).
 *
 * Read paths for the Newsletter subscribers surface. Mutations and the CSV
 * export live in `newsletter-actions.ts`. Emails are subscription data — this
 * module is only reachable behind the ADMIN-tier NEWSLETTER permission, never
 * from any public reader. Token hashes/expiries are never selected here.
 */

export type NewsletterSubscriberListItem = {
  id: string;
  email: string;
  status: SubscriberStatus;
  source: string | null;
  consentAt: Date;
  confirmedAt: Date | null;
  unsubscribedAt: Date | null;
  createdAt: Date;
};

export type NewsletterSort = "date-desc" | "date-asc" | "email-asc";

export type NewsletterListFilter = {
  q?: string;
  status?: SubscriberStatus;
  sort?: NewsletterSort;
  page?: number;
};

export const NEWSLETTER_PAGE_SIZE = 50;

export const NEWSLETTER_STATUS_OPTIONS: { value: SubscriberStatus; label: string }[] = [
  { value: "PENDING", label: "Pending" },
  { value: "SUBSCRIBED", label: "Subscribed" },
  { value: "UNSUBSCRIBED", label: "Unsubscribed" },
];

export const NEWSLETTER_STATUS_LABEL: Record<SubscriberStatus, string> = {
  PENDING: "Pending",
  SUBSCRIBED: "Subscribed",
  UNSUBSCRIBED: "Unsubscribed",
};

export const NEWSLETTER_SORT_OPTIONS: { value: NewsletterSort; label: string }[] = [
  { value: "date-desc", label: "Most recent" },
  { value: "date-asc", label: "Oldest first" },
  { value: "email-asc", label: "Email (A–Z)" },
];

function buildWhere(filter: NewsletterListFilter): Prisma.SubscriberWhereInput {
  const query = (filter.q ?? "").trim();
  const where: Prisma.SubscriberWhereInput = {};
  if (query) {
    // Emails are stored normalized (lowercased); an insensitive contains keeps
    // the search forgiving for admin typing while staying exact on the data.
    where.email = { contains: query, mode: "insensitive" };
  }
  if (filter.status) where.status = filter.status;
  return where;
}

function buildOrderBy(
  sort: NewsletterSort | undefined,
): Prisma.SubscriberOrderByWithRelationInput[] {
  switch (sort) {
    case "date-asc":
      return [{ createdAt: "asc" }];
    case "email-asc":
      return [{ email: "asc" }, { createdAt: "desc" }];
    case "date-desc":
    default:
      return [{ createdAt: "desc" }];
  }
}

const listSelect = {
  id: true,
  email: true,
  status: true,
  source: true,
  consentAt: true,
  confirmedAt: true,
  unsubscribedAt: true,
  createdAt: true,
} satisfies Prisma.SubscriberSelect;

/** Paginated, filterable subscriber listing (recent first by default). */
export async function listNewsletterSubscribers(
  filter: NewsletterListFilter = {},
): Promise<{
  items: NewsletterSubscriberListItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, filter.page ?? 1);
  const where = buildWhere(filter);

  const [rows, total] = await Promise.all([
    db.subscriber.findMany({
      where,
      orderBy: buildOrderBy(filter.sort),
      skip: (page - 1) * NEWSLETTER_PAGE_SIZE,
      take: NEWSLETTER_PAGE_SIZE,
      select: listSelect,
    }),
    db.subscriber.count({ where }),
  ]);

  return {
    items: rows.map((row) => ({
      id: row.id,
      email: row.email,
      status: row.status,
      source: row.source,
      consentAt: row.consentAt,
      confirmedAt: row.confirmedAt,
      unsubscribedAt: row.unsubscribedAt,
      createdAt: row.createdAt,
    })),
    total,
    page,
    pageSize: NEWSLETTER_PAGE_SIZE,
  };
}

export type NewsletterSummary = {
  pending: number;
  subscribed: number;
  unsubscribed: number;
  total: number;
};

/** Status breakdown for the page header summary. */
export async function getNewsletterSummary(): Promise<NewsletterSummary> {
  const [pending, subscribed, unsubscribed] = await Promise.all([
    db.subscriber.count({ where: { status: "PENDING" } }),
    db.subscriber.count({ where: { status: "SUBSCRIBED" } }),
    db.subscriber.count({ where: { status: "UNSUBSCRIBED" } }),
  ]);
  return {
    pending,
    subscribed,
    unsubscribed,
    total: pending + subscribed + unsubscribed,
  };
}