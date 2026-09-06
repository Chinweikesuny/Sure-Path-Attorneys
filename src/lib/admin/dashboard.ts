import "server-only";
import { db } from "@/lib/db";

/**
 * Server-side data assembly for the /admin dashboard. All figures are derived
 * from the database on request — nothing is hard-coded. Cheap count + recent-
 * row queries only; no expensive health checks.
 */

export type DashboardStats = {
  insightsPublished: number;
  insightsDraft: number;
  teamMembers: number;
  practiceAreas: number;
  monthlyReports: number;
  openCareers: number;
  totalApplications: number;
  pendingApplications: number;
  openEnquiries: number;
  unassignedEnquiries: number;
  followUpDue: number;
};

export type RecentActivity = {
  id: string;
  actorName: string | null;
  action: string;
  entityType: string;
  createdAt: Date;
};

const ACTIVE_ADMIN_SELECT = { id: true, name: true } as const;

/** Database-backed content + lead-operation counts for the dashboard. */
export async function getDashboardStats(): Promise<DashboardStats> {
  const [insightsPublished, insightsDraft, teamMembers, practiceAreas, monthlyReports, openCareers, totalApplications, pendingApplications, openEnquiries, unassignedEnquiries, followUpDue] =
    await db.$transaction([
      db.article.count({ where: { status: "PUBLISHED" } }),
      db.article.count({ where: { status: "DRAFT" } }),
      db.teamMember.count(),
      db.practiceArea.count(),
      db.monthlyReport.count(),
      db.job.count({ where: { status: "PUBLISHED" } }),
      db.jobApplication.count(),
      db.jobApplication.count({ where: { status: "SUBMITTED" } }),
      db.enquiry.count({ where: { status: { in: ["NEW", "IN_REVIEW"] } } }),
      db.enquiry.count({
        where: { status: { in: ["NEW", "IN_REVIEW"] }, assignedToId: null },
      }),
      db.enquiry.count({
        where: {
          status: { in: ["NEW", "IN_REVIEW"] },
          followUpAt: { lte: endOfTodayUtc() },
        },
      }),
    ]);

  return {
    insightsPublished,
    insightsDraft,
    teamMembers,
    practiceAreas,
    monthlyReports,
    openCareers,
    totalApplications,
    pendingApplications,
    openEnquiries,
    unassignedEnquiries,
    followUpDue,
  };
}

/** 23:59:59.999 UTC of today — the inclusive upper bound for "due by today". */
function endOfTodayUtc(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999),
  );
}

/**
 * Most recent audit events (actor name resolved from the admin directory).
 * Only rows actually written to the audit log are shown.
 */
export async function getRecentActivity(limit = 6): Promise<RecentActivity[]> {
  const rows = await db.auditLog.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
    include: { actor: { select: ACTIVE_ADMIN_SELECT } },
  });

  return rows.map((row) => ({
    id: row.id,
    actorName: row.actor?.name ?? null,
    action: row.action,
    entityType: row.entityType,
    createdAt: row.createdAt,
  }));
}