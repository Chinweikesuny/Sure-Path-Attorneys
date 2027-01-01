import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@prisma/client";
import type { AuditAction, AuditEntityType } from "@/lib/auth/audit";

/**
 * Read-only admin query layer for the Audit Log (Phase 11).
 *
 * The viewer never writes audit rows; the append-only writer is the
 * centralized `logAudit` in `lib/auth/audit.ts`. The action and entity-type
 * listings below mirror the writer's declared taxonomy (typed against it at
 * compile time) so the filters can never invent new audit actions.
 */

export const AUDIT_PAGE_SIZE = 50;

/** All audit actions in display order. Mirrors the AuditAction union. */
export const AUDIT_ACTIONS: readonly AuditAction[] = [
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
  "REPORT_LEADS_EXPORTED",
  "PASSWORD_SET",
  "PASSWORD_CHANGED",
  "PASSWORD_RESET_COMPLETED",
  "MATTER_TASK_STATUS_CHANGED",
  "DIARY_EVENT_COMPLETED",
];

/** All audit entity types in display order. Mirrors the AuditEntityType union. */
export const AUDIT_ENTITY_TYPES: readonly AuditEntityType[] = [
  "AdminUser",
  "AdministratorInvitation",
  "SiteSetting",
  "TeamMember",
  "PracticeArea",
  "Article",
  "Category",
  "Tag",
  "MonthlyReport",
  "Job",
  "JobApplication",
  "Media",
  "Enquiry",
  "EnquiryNote",
  "Subscriber",
  "LegalStaff",
  "Client",
  "Matter",
  "Court",
  "Judge",
  "MatterParty",
  "CalendarEvent",
  "Activity",
  "Document",
];

export type AuditLogFilter = {
  action?: string;
  entityType?: string;
  q?: string;
  /** Inclusive start day, YYYY-MM-DD (UTC). */
  from?: string;
  /** Inclusive end day, YYYY-MM-DD (UTC). */
  to?: string;
  page?: number;
};

/** Narrower projection of the AuditLog row and its actor for the viewer. */
export type AuditLogListItem = {
  id: string;
  actor: { id: string; name: string; role: string } | null;
  action: string;
  entityType: string;
  entityId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Prisma.JsonValue | null;
  createdAt: Date;
};

export type AuditLogPage = {
  items: AuditLogListItem[];
  total: number;
  page: number;
  pageSize: number;
};

const ITEM_SELECT = {
  id: true,
  actor: { select: { id: true, name: true, role: true } },
  action: true,
  entityType: true,
  entityId: true,
  ipAddress: true,
  userAgent: true,
  metadata: true,
  createdAt: true,
} satisfies Prisma.AuditLogSelect;

/**
 * Strict YYYY-MM-DD parser. Returns null for anything malformed or impossible
 * (e.g. 2026-02-31) so malformed dates simply fall back to "no bound",
 * never producing an invalid Prisma query.
 */
export function parseAuditDate(value: string | undefined): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  const roundTrips =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;
  return roundTrips ? date : null;
}

function buildWhere(filter: AuditLogFilter): Prisma.AuditLogWhereInput {
  const where: Prisma.AuditLogWhereInput = {};

  const action = filter.action?.trim();
  if (action) {
    if ((AUDIT_ACTIONS as readonly string[]).includes(action)) {
      where.action = action;
    }
  }

  const entityType = filter.entityType?.trim();
  if (entityType) {
    if ((AUDIT_ENTITY_TYPES as readonly string[]).includes(entityType)) {
      where.entityType = entityType;
    }
  }

  const q = filter.q?.trim();
  if (q) {
    where.OR = [
      { actor: { is: { name: { contains: q, mode: "insensitive" } } } },
      { actor: { is: { email: { contains: q, mode: "insensitive" } } } },
      { entityId: { contains: q, mode: "insensitive" } },
    ];
  }

  const from = parseAuditDate(filter.from);
  const to = parseAuditDate(filter.to);
  const range: Prisma.AuditLogWhereInput[] = [];
  if (from) range.push({ createdAt: { gte: from } });
  if (to)
    range.push({
      createdAt: {
        lte: new Date(
          Date.UTC(
            to.getUTCFullYear(),
            to.getUTCMonth(),
            to.getUTCDate(),
            23,
            59,
            59,
            999,
          ),
        ),
      },
    });
  if (range.length > 0) where.AND = range;

  return where;
}

function parsePage(value: number | undefined): number {
  if (typeof value !== "number" || Number.isNaN(value)) return 1;
  return Math.max(1, Math.floor(value));
}

export async function listAuditEvents(
  filter: AuditLogFilter = {},
): Promise<AuditLogPage> {
  const page = parsePage(filter.page);
  const where = buildWhere(filter);

  const [items, total] = await Promise.all([
    db.auditLog.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * AUDIT_PAGE_SIZE,
      take: AUDIT_PAGE_SIZE,
      select: ITEM_SELECT,
    }),
    db.auditLog.count({ where }),
  ]);

  return { items, total, page, pageSize: AUDIT_PAGE_SIZE };
}