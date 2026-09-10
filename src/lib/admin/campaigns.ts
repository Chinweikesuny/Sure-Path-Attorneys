import { db } from "@/lib/db";
import { type Prisma, CampaignStatus } from "@prisma/client";

/**
 * Admin campaign query layer (Phase 23).
 *
 * Read paths for the Newsletter » Campaigns surface. Mutations and the send
 * engine live in `campaign-actions.ts` / `campaign-engine.ts`. Deliberately
 * framework-free (no `server-only`) so the DB-backed test suite can pin the
 * listing/summary queries directly — the same convention as `analytics.ts`. It
 * is only ever reached behind the ADMIN-tier NEWSLETTER permission, never from
 * a public reader. Recipient emails and token hashes are never selected here.
 */

export type CampaignListItem = {
  id: string;
  title: string;
  subject: string;
  status: CampaignStatus;
  recipientCount: number;
  successCount: number;
  failureCount: number;
  sentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CampaignDetail = CampaignListItem & {
  bodyMarkdown: string;
  createdById: string | null;
  createdByName: string | null;
};

export const CAMPAIGN_STATUS_OPTIONS: { value: CampaignStatus; label: string }[] = [
  { value: "DRAFT", label: "Draft" },
  { value: "SENDING", label: "Sending" },
  { value: "SENT", label: "Sent" },
  { value: "FAILED", label: "Failed" },
];

export const CAMPAIGN_STATUS_LABEL: Record<CampaignStatus, string> = {
  DRAFT: "Draft",
  SENDING: "Sending",
  SENT: "Sent",
  FAILED: "Failed",
};

type CampaignSort = "date-desc" | "date-asc" | "title-asc";

export type { CampaignSort };

export const CAMPAIGN_SORT_OPTIONS: { value: CampaignSort; label: string }[] = [
  { value: "date-desc", label: "Most recent" },
  { value: "date-asc", label: "Oldest first" },
  { value: "title-asc", label: "Title (A–Z)" },
];

export type CampaignListFilter = {
  q?: string;
  status?: CampaignStatus;
  sort?: CampaignSort;
  page?: number;
};

export const CAMPAIGN_PAGE_SIZE = 50;

function buildWhere(filter: CampaignListFilter): Prisma.CampaignWhereInput {
  const query = (filter.q ?? "").trim();
  const where: Prisma.CampaignWhereInput = {};
  if (query) where.title = { contains: query, mode: "insensitive" };
  if (filter.status) where.status = filter.status;
  return where;
}

function buildOrderBy(sort: CampaignSort | undefined): Prisma.CampaignOrderByWithRelationInput[] {
  switch (sort) {
    case "date-asc":
      return [{ createdAt: "asc" }];
    case "title-asc":
      return [{ title: "asc" }, { createdAt: "desc" }];
    case "date-desc":
    default:
      return [{ createdAt: "desc" }];
  }
}

const listSelect = {
  id: true,
  title: true,
  subject: true,
  status: true,
  recipientCount: true,
  successCount: true,
  failureCount: true,
  sentAt: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.CampaignSelect;

/** Paginated, filterable campaign listing (recent first by default). */
export async function listCampaigns(
  filter: CampaignListFilter = {},
): Promise<{ items: CampaignListItem[]; total: number; page: number; pageSize: number }> {
  const page = Math.max(1, filter.page ?? 1);
  const where = buildWhere(filter);

  const [rows, total] = await Promise.all([
    db.campaign.findMany({
      where,
      orderBy: buildOrderBy(filter.sort),
      skip: (page - 1) * CAMPAIGN_PAGE_SIZE,
      take: CAMPAIGN_PAGE_SIZE,
      select: listSelect,
    }),
    db.campaign.count({ where }),
  ]);

  return {
    items: rows.map((row) => ({ ...row })),
    total,
    page,
    pageSize: CAMPAIGN_PAGE_SIZE,
  };
}

export type CampaignSummary = {
  drafts: number;
  sent: number;
  failed: number;
  totalRecipients: number;
};

/** Aggregate summary for the campaigns header. */
export async function getCampaignSummary(): Promise<CampaignSummary> {
  const [drafts, sent, failed, recipientAgg] = await Promise.all([
    db.campaign.count({ where: { status: "DRAFT" } }),
    db.campaign.count({ where: { status: "SENT" } }),
    db.campaign.count({ where: { status: "FAILED" } }),
    db.campaign.aggregate({ _sum: { recipientCount: true } }),
  ]);
  return {
    drafts,
    sent,
    failed,
    totalRecipients: recipientAgg._sum.recipientCount ?? 0,
  };
}

/** A single campaign for the detail/edit surface. */
export async function getCampaign(id: string): Promise<CampaignDetail | null> {
  const row = await db.campaign.findUnique({
    where: { id },
    select: {
      ...listSelect,
      bodyMarkdown: true,
      createdById: true,
      createdBy: { select: { name: true } },
    },
  });
  if (!row) return null;
  return {
    id: row.id,
    title: row.title,
    subject: row.subject,
    bodyMarkdown: row.bodyMarkdown,
    createdById: row.createdById,
    createdByName: row.createdBy?.name ?? null,
    status: row.status,
    recipientCount: row.recipientCount,
    successCount: row.successCount,
    failureCount: row.failureCount,
    sentAt: row.sentAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

/** Number of confirmed (SUBSCRIBED) subscribers — the send audience. */
export async function countEligibleRecipients(): Promise<number> {
  return db.subscriber.count({ where: { status: "SUBSCRIBED" } });
}

export type DuplicateCampaignResult = { ok: true; id: string; title: string } | { ok: false; error: string };

/**
 * Clone a campaign as a fresh DRAFT (Phase 24). Copies the title (with a
 * "Copy of " prefix), subject and body markdown only — counters, recipients,
 * tokens and send outcomes are never carried over, and the new draft is
 * attributed to `createdById`. A campaign currently mid-send (SENDING) cannot
 * be duplicated because its state is transient.
 */
export async function duplicateCampaignForAdmin(
  campaignId: string,
  createdById?: string | null,
): Promise<DuplicateCampaignResult> {
  const source = await db.campaign.findUnique({
    where: { id: campaignId },
    select: { id: true, title: true, subject: true, bodyMarkdown: true, status: true },
  });
  if (!source) return { ok: false, error: "This campaign no longer exists." };
  if (source.status === "SENDING") {
    return { ok: false, error: "A campaign that is currently sending cannot be duplicated yet." };
  }
  const title = `Copy of ${source.title}`;
  const created = await db.campaign.create({
    data: {
      title,
      subject: source.subject,
      bodyMarkdown: source.bodyMarkdown,
      status: "DRAFT",
      createdById: createdById ?? null,
    },
    select: { id: true },
  });
  return { ok: true, id: created.id, title };
}

/**
 * Opt-outs recorded after a campaign's send date (Phase 24). Returns `null`
 * when the campaign has never been sent. This is an informational delta only —
 * there is no delivery tracking, so it deliberately does NOT claim the drop is
 * caused by this email. Opt-outs before the send are excluded.
 */
export async function countUnsubscribesSince(campaignId: string): Promise<number | null> {
  const campaign = await db.campaign.findUnique({
    where: { id: campaignId },
    select: { sentAt: true },
  });
  if (!campaign?.sentAt) return null;
  return db.subscriber.count({
    where: { status: "UNSUBSCRIBED", unsubscribedAt: { gt: campaign.sentAt } },
  });
}
