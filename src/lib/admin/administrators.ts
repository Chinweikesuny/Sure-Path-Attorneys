import "server-only";
import { db } from "@/lib/db";
import { AdminRole, AdminStatus, type Prisma } from "@prisma/client";

/**
 * Admin query layer for the Administrators Console.
 *
 * Read paths only. Mutations live in `administrators-actions.ts` (server
 * actions) which delegate to the services in `lib/auth/admin-service.ts`.
 * Sensitive fields (token hashes) are never selected.
 */

export type AdministratorSort =
  | "name-asc"
  | "role-asc"
  | "last-login-desc"
  | "created-desc";

export type AdministratorListFilter = {
  q?: string;
  status?: AdminStatus;
  role?: AdminRole;
  sort?: AdministratorSort;
  page?: number;
};

export type AdministratorListItem = {
  id: string;
  name: string;
  email: string;
  role: AdminRole;
  status: AdminStatus;
  invitedAt: Date;
  acceptedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  /** The most recent not-yet-accepted, not-revoked invitation, if any. */
  pendingInvitation: { id: string; role: AdminRole; expiresAt: Date } | null;
};

export type InvitationStatus = "PENDING" | "EXPIRED" | "REVOKED" | "ACCEPTED";

export type InvitationListFilter = {
  q?: string;
  status?: InvitationStatus;
  page?: number;
};

export type InvitationListItem = {
  id: string;
  email: string;
  role: AdminRole;
  invitedAt: Date;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
  inviterName: string | null;
  /** Status of the matching AdminUser row (email), when one exists. */
  inviteeStatus: AdminStatus | null;
};

const PAGE_SIZE = 50;

const PENDING_INVITATION_SELECT = {
  where: { acceptedAt: null, revokedAt: null },
  orderBy: { expiresAt: "desc" as const },
  take: 1,
  select: { id: true, role: true, expiresAt: true },
} as const;

function buildAdminWhere(
  filter: AdministratorListFilter,
): Prisma.AdminUserWhereInput {
  const query = filter.q?.trim();
  const where: Prisma.AdminUserWhereInput = {};
  if (query) {
    where.OR = [
      { name: { contains: query, mode: "insensitive" } },
      { email: { contains: query, mode: "insensitive" } },
    ];
  }
  if (filter.status) where.status = filter.status;
  if (filter.role) where.role = filter.role;
  return where;
}

function buildAdminOrderBy(
  sort: AdministratorSort | undefined,
): Prisma.AdminUserOrderByWithRelationInput[] {
  switch (sort) {
    case "role-asc":
      return [{ role: "asc" }, { name: "asc" }];
    case "last-login-desc":
      return [{ lastLoginAt: { sort: "desc", nulls: "last" } }, { name: "asc" }];
    case "created-desc":
      return [{ createdAt: "desc" }];
    case "name-asc":
    default:
      return [{ name: "asc" }, { createdAt: "desc" }];
  }
}

/** Paginated, filterable administrator directory listing. */
export async function listAdministrators(
  filter: AdministratorListFilter,
): Promise<{
  administrators: AdministratorListItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, filter.page ?? 1);
  const where = buildAdminWhere(filter);

  const [rows, total] = await Promise.all([
    db.adminUser.findMany({
      where,
      orderBy: buildAdminOrderBy(filter.sort),
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        invitedAt: true,
        acceptedAt: true,
        lastLoginAt: true,
        createdAt: true,
        updatedAt: true,
        invitationsSent: PENDING_INVITATION_SELECT,
      },
    }),
    db.adminUser.count({ where }),
  ]);

  return {
    administrators: rows.map(({ invitationsSent, ...admin }) => ({
      ...admin,
      pendingInvitation: invitationsSent[0] ?? null,
    })),
    total,
    page,
    pageSize: PAGE_SIZE,
  };
}

function buildInvitationWhere(
  filter: InvitationListFilter,
): Prisma.AdministratorInvitationWhereInput {
  const query = filter.q?.trim();
  const and: Prisma.AdministratorInvitationWhereInput[] = [];
  if (query) {
    and.push({ email: { contains: query, mode: "insensitive" } });
  }
  if (filter.status) {
    const now = new Date();
    switch (filter.status) {
      case "PENDING":
        and.push({ acceptedAt: null, revokedAt: null, expiresAt: { gte: now } });
        break;
      case "EXPIRED":
        and.push({ acceptedAt: null, revokedAt: null, expiresAt: { lt: now } });
        break;
      case "REVOKED":
        and.push({ revokedAt: { not: null } });
        break;
      case "ACCEPTED":
        and.push({ acceptedAt: { not: null } });
        break;
    }
  }
  return and.length > 0 ? { AND: and } : {};
}

/** Paginated invitation listing with derived status (pending/expired/revoked/accepted). */
export async function listInvitations(
  filter: InvitationListFilter,
): Promise<{
  invitations: InvitationListItem[];
  total: number;
  page: number;
  pageSize: number;
}> {
  const page = Math.max(1, filter.page ?? 1);
  const where = buildInvitationWhere(filter);

  const [rows, total] = await Promise.all([
    db.administratorInvitation.findMany({
      where,
      orderBy: [{ invitedAt: "desc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        email: true,
        role: true,
        invitedAt: true,
        expiresAt: true,
        acceptedAt: true,
        revokedAt: true,
        inviter: { select: { name: true } },
      },
    }),
    db.administratorInvitation.count({ where }),
  ]);

  const emails = [...new Set(rows.map((row) => row.email))];
  const adminByEmail =
    emails.length > 0
      ? await db.adminUser.findMany({
          where: { email: { in: emails } },
          select: { email: true, status: true },
        })
      : [];
  const statusByEmail = new Map(
    adminByEmail.map((admin) => [admin.email, admin.status]),
  );

  return {
    invitations: rows.map(({ inviter, ...invitation }) => ({
      ...invitation,
      inviterName: inviter?.name ?? null,
      inviteeStatus: statusByEmail.get(invitation.email) ?? null,
    })),
    total,
    page,
    pageSize: PAGE_SIZE,
  };
}