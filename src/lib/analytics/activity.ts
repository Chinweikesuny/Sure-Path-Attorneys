import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import { auditActionLabel, auditEntityLabel } from "@/lib/admin/format";
import type { AuditAction } from "@/lib/auth/audit";
import {
  actionCategory,
  buildDescription,
  deriveChanges,
  flattenMetadata,
} from "@/lib/analytics/activity-shape";
import type {
  ActivityCategory,
  ActivityDetail,
  ActivityFeedItem,
} from "@/lib/analytics/types";

/**
 * Read model for the interactive Live Activity feed (phase — audit explorer).
 *
 * ONE authoritative administrative activity source: the append-only AuditLog.
 * Every feed row and every detail page is a real AuditLog record produced by
 * `logAudit` in `lib/auth/audit.ts` — nothing here writes events, and nothing
 * Analytics-only is ever created. This module deliberately carries no
 * `server-only` marker so the DB-backed suite can pin the projections directly
 * (same convention as `service.ts`).
 */

/** All audit actions in display order — typed against the writer's union. */
export const ACTIVITY_ACTION_OPTIONS: readonly AuditAction[] = [
  "ADMIN_BOOTSTRAPPED",
  "ADMIN_SIGN_IN",
  "ADMIN_SIGN_OUT",
  "ADMIN_INVITED",
  "ADMIN_INVITATION_ACCEPTED",
  "ADMIN_INVITATION_REVOKED",
  "ADMIN_STATUS_CHANGED",
  "ADMIN_ROLE_CHANGED",
  "ADMIN_REMOVED",
  "SITE_SETTINGS_UPDATED",
  "TEAM_MEMBER_CREATED",
  "TEAM_MEMBER_UPDATED",
  "TEAM_MEMBER_PUBLISHED",
  "TEAM_MEMBER_UNPUBLISHED",
  "TEAM_MEMBER_ARCHIVED",
  "TEAM_MEMBER_DELETED",
  "ARTICLE_CREATED",
  "ARTICLE_UPDATED",
  "ARTICLE_PUBLISHED",
  "ARTICLE_UNPUBLISHED",
  "ARTICLE_ARCHIVED",
  "ARTICLE_DELETED",
  "CATEGORY_CREATED",
  "CATEGORY_UPDATED",
  "CATEGORY_DELETED",
  "TAG_CREATED",
  "TAG_UPDATED",
  "TAG_DELETED",
  "PRACTICE_AREA_CREATED",
  "PRACTICE_AREA_UPDATED",
  "PRACTICE_AREA_PUBLISHED",
  "PRACTICE_AREA_UNPUBLISHED",
  "PRACTICE_AREA_ARCHIVED",
  "PRACTICE_AREA_DELETED",
  "REPORT_CREATED",
  "REPORT_UPDATED",
  "REPORT_PUBLISHED",
  "REPORT_UNPUBLISHED",
  "REPORT_ARCHIVED",
  "REPORT_DELETED",
  "REPORT_PDF_DOWNLOADED",
  "REPORT_LEADS_EXPORTED",
  "JOB_CREATED",
  "JOB_UPDATED",
  "JOB_PUBLISHED",
  "JOB_CLOSED",
  "JOB_ARCHIVED",
  "JOB_DELETED",
  "APPLICATION_STATUS_CHANGED",
  "MEDIA_UPLOADED",
  "MEDIA_UPDATED",
  "MEDIA_VISIBILITY_CHANGED",
  "MEDIA_SIGNED_URL_GENERATED",
  "MEDIA_DELETED",
  "ENQUIRY_STATUS_CHANGED",
  "ENQUIRY_ASSIGNED",
  "ENQUIRY_NOTE_ADDED",
  "ENQUIRY_DELETED",
  "ENQUIRY_FOLLOW_UP_SET",
  "ENQUIRY_LAST_CONTACTED_SET",
  "SUBSCRIBER_UNSUBSCRIBED",
  "SUBSCRIBER_REACTIVATED",
  "SUBSCRIBER_DELETED",
  "NEWSLETTER_EXPORTED",
  "CAMPAIGN_CREATED",
  "CAMPAIGN_UPDATED",
  "CAMPAIGN_SENT",
  "CAMPAIGN_TEST_SENT",
  "CAMPAIGN_DUPLICATED",
  "CAMPAIGN_FORCE_FAILED",
  "PASSWORD_SET",
  "PASSWORD_CHANGED",
  "PASSWORD_RESET_COMPLETED",
  "NOTIFICATION_READ",
  "NOTIFICATION_DISMISSED",
];

export type ActivityFeedFilter = {
  category?: ActivityCategory | "";
  actorId?: string | "";
  action?: string | "";
  /** Inclusive lower bound (instant). */
  from?: Date | null;
  /** Inclusive upper bound (instant). */
  to?: Date | null;
};

const FEED_SELECT = {
  id: true,
  action: true,
  entityType: true,
  entityId: true,
  metadata: true,
  ipAddress: true,
  userAgent: true,
  createdAt: true,
  actor: { select: { id: true, name: true, role: true } },
} satisfies Prisma.AuditLogSelect;

type FeedRow = Prisma.AuditLogGetPayload<{ select: typeof FEED_SELECT }>;

/** Resource name straight from the audit record when present (title/name). */
function metadataName(metadata: unknown): string | null {
  if (!metadata || typeof metadata !== "object") return null;
  const value = (metadata as Record<string, unknown>).title ?? (metadata as Record<string, unknown>).name;
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

/** Fallback DB resolution so entity names display even without metadata. */
async function resolveResourceName(
  entityType: string,
  entityId: string | null,
  metadata: Prisma.JsonValue | null,
): Promise<string | null> {
  const fromMetadata = metadataName(metadata);
  if (fromMetadata) return fromMetadata;
  if (!entityId) return null;
  try {
    switch (entityType) {
      case "MonthlyReport":
        return (await db.monthlyReport.findUnique({ where: { id: entityId }, select: { title: true } }))?.title ?? null;
      case "Article":
        return (await db.article.findUnique({ where: { id: entityId }, select: { title: true } }))?.title ?? null;
      case "Job":
        return (await db.job.findUnique({ where: { id: entityId }, select: { title: true } }))?.title ?? null;
      case "Campaign":
        return (await db.campaign.findUnique({ where: { id: entityId }, select: { title: true } }))?.title ?? null;
      case "TeamMember":
        return (await db.teamMember.findUnique({ where: { id: entityId }, select: { name: true } }))?.name ?? null;
      case "PracticeArea":
        return (await db.practiceArea.findUnique({ where: { id: entityId }, select: { name: true } }))?.name ?? null;
      case "Category":
        return (await db.category.findUnique({ where: { id: entityId }, select: { name: true } }))?.name ?? null;
      case "Tag":
        return (await db.tag.findUnique({ where: { id: entityId }, select: { name: true } }))?.name ?? null;
      case "Enquiry":
        return (await db.enquiry.findUnique({ where: { id: entityId }, select: { subject: true } }))?.subject ?? null;
      case "JobApplication":
        return (
          await db.jobApplication.findUnique({
            where: { id: entityId },
            select: { job: { select: { title: true } } },
          })
        )?.job?.title ?? null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

function actorFor(row: FeedRow): { id: string; name: string; role: string } | null {
  if (!row.actor) return null;
  return { id: row.actor.id, name: row.actor.name, role: row.actor.role };
}

function toFeedItem(row: FeedRow): ActivityFeedItem {
  return {
    id: row.id,
    source: actionCategory(row.action, row.entityType),
    action: row.action,
    actionLabel: auditActionLabel(row.action),
    actor: actorFor(row),
    resource: {
      type: row.entityType,
      typeLabel: auditEntityLabel(row.entityType),
      name: metadataName(row.metadata),
    },
    at: row.createdAt.toISOString(),
  };
}

function buildWhere(filter: ActivityFeedFilter): Prisma.AuditLogWhereInput {
  const where: Prisma.AuditLogWhereInput = {};
  const action = filter.action?.trim();
  if (action) where.action = action;
  const actorId = filter.actorId?.trim();
  if (actorId) where.actorId = actorId;
  if (filter.from || filter.to) {
    const range: Prisma.AuditLogWhereInput[] = [];
    if (filter.from) range.push({ createdAt: { gte: filter.from } });
    if (filter.to) range.push({ createdAt: { lte: filter.to } });
    where.AND = range;
  }
  return where;
}

export async function listActivityFeed(
  filter: ActivityFeedFilter = {},
  opts: { limit?: number } = {},
): Promise<{ items: ActivityFeedItem[]; generatedAt: string }> {
  const limit = Math.max(1, Math.min(50, opts.limit ?? 20));
  // Category is derived (action + entity), so resolve it server-side after a
  // slightly larger fetch, then clamp to the limit — still one authoritative
  // query, never a tiny client-side dataset.
  const rows = await db.auditLog.findMany({
    where: buildWhere(filter),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: limit * 4,
    select: FEED_SELECT,
  });

  const category = filter.category;
  const visible = category
    ? rows.filter((row) => actionCategory(row.action, row.entityType) === category)
    : rows;

  return {
    items: visible.slice(0, limit).map(toFeedItem),
    generatedAt: new Date().toISOString(),
  };
}

export async function getActivityDetail(id: string): Promise<ActivityDetail | null> {
  const row = await db.auditLog.findUnique({ where: { id }, select: FEED_SELECT });
  if (!row) return null;

  const entityLabel = auditEntityLabel(row.entityType);
  const actionLabel = auditActionLabel(row.action);
  const actor = actorFor(row);
  const resourceName = await resolveResourceName(row.entityType, row.entityId, row.metadata);

  return {
    id: row.id,
    source: actionCategory(row.action, row.entityType),
    action: row.action,
    actionLabel,
    actor,
    resource: {
      type: row.entityType,
      typeLabel: entityLabel,
      id: row.entityId,
      name: resourceName,
    },
    description: buildDescription({
      actorName: actor?.name,
      action: row.action,
      entityLabel,
      resourceName,
    }),
    timestamp: row.createdAt.toISOString(),
    changes: deriveChanges(row.action, row.metadata as Record<string, unknown> | null),
    technical: {
      entityId: row.entityId,
      ipAddress: row.ipAddress,
      userAgent: row.userAgent,
      metadata: flattenMetadata(row.metadata as Record<string, unknown> | null),
    },
  };
}

export async function listActivityActors(): Promise<{ id: string; name: string }[]> {
  const rows = await db.auditLog.findMany({
    where: { actorId: { not: null } },
    distinct: ["actorId"],
    select: { actorId: true, actor: { select: { id: true, name: true } } },
  });
  return rows
    .map((row) => row.actor)
    .filter((actor): actor is { id: string; name: string } => actor !== null)
    .sort((a, b) => a.name.localeCompare(b.name));
}