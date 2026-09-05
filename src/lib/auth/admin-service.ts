import { db } from "@/lib/db";
import { AdminStatus, AdminRole } from "@prisma/client";
import {
  generateToken,
  hashToken,
  secretsMatch,
  hashesMatch,
} from "@/lib/auth/tokens";
import { canManageRole } from "@/lib/auth/rbac";
import { logAudit } from "@/lib/auth/audit";

/**
 * Administrator provisioning + directory services: Super Admin bootstrap,
 * invitations and directory management (role/status changes, revocation).
 *
 * Bootstrap and invitations are the ONLY two ways an `AdminUser` row is
 * created, which is what turns an authenticated Google identity into an
 * administrator. Email is never hard-coded; identities come from the
 * authenticated session at runtime.
 *
 * Directory mutations below enforce the same hierarchy (via `canManageRole`)
 * and the same self/last-Super-Admin protections on the server. The API/action
 * layer adds the permission gate (`ADMIN_EDIT`, `ADMIN_SUSPEND`, ...).
 */

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type SessionIdentity = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
};

export type AdminResult<TData = undefined> =
  | { ok: true; data: TData }
  | { ok: false; reason: string };

export async function isBootstrapTokenConfigured(): Promise<boolean> {
  return Boolean(process.env.ADMIN_BOOTSTRAP_TOKEN);
}

/**
 * Creates the initial SUPER_ADMIN for the authenticated Google identity.
 *
 * The bootstrap token is held in the environment (`ADMIN_BOOTSTRAP_TOKEN`),
 * never in source, logs or the browser. The flow is disabled once a Super
 * Admin exists (and the operator should remove the env var after use).
 */
export async function performBootstrap(input: {
  identity: SessionIdentity;
  token: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<AdminResult<{ adminId: string }>> {
  const configured = await isBootstrapTokenConfigured();
  if (!configured || !input.token) {
    return { ok: false, reason: "BOOTSTRAP_DISABLED" };
  }

  const existingActive = await db.adminUser.count({
    where: { OR: [{ role: "SUPER_ADMIN" }, { status: "ACTIVE" }] },
  });
  if (existingActive > 0) {
    return { ok: false, reason: "ALREADY_EXISTS" };
  }

  if (!secretsMatch(input.token, process.env.ADMIN_BOOTSTRAP_TOKEN as string)) {
    return { ok: false, reason: "INVALID_TOKEN" };
  }

  const admin = await db.adminUser.create({
    data: {
      userId: input.identity.id,
      email: input.identity.email.toLowerCase().trim(),
      name: input.identity.name,
      image: input.identity.image,
      role: AdminRole.SUPER_ADMIN,
      status: AdminStatus.ACTIVE,
      acceptedAt: new Date(),
      lastLoginAt: new Date(),
    },
  });

  await logAudit({
    actorId: admin.id,
    action: "ADMIN_BOOTSTRAPPED",
    entityType: "AdminUser",
    entityId: admin.id,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: { email: admin.email },
  });

return { ok: true, data: { adminId: admin.id } };
}

// ---------------------------------------------------------------------------
// Directory management (Phase 10 — Administrators Console)
// ---------------------------------------------------------------------------

/** Supported status-management operations (map 1:1 to the AdminStatus enum). */
export type AdministratorStatusOperation =
  | "SUSPEND"
  | "REACTIVATE"
  | "DISABLE"
  | "REINSTATE";

/** Legal input → output transitions for each operation. */
const STATUS_TRANSITIONS: Record<
  AdministratorStatusOperation,
  { from: AdminStatus[]; to: AdminStatus }
> = {
  SUSPEND: { from: [AdminStatus.ACTIVE], to: AdminStatus.SUSPENDED },
  REACTIVATE: { from: [AdminStatus.SUSPENDED], to: AdminStatus.ACTIVE },
  DISABLE: {
    from: [AdminStatus.ACTIVE, AdminStatus.SUSPENDED],
    to: AdminStatus.DISABLED,
  },
  REINSTATE: { from: [AdminStatus.DISABLED], to: AdminStatus.ACTIVE },
};

/**
 * Changes an administrator's role (ADMIN_EDIT gate lives in the caller).
 *
 * Hierarchy + escalation rules are enforced here:
 *   - actors can only manage strictly lower-ranked roles (`canManageRole`)
 *   - the NEW role must also be a role the actor is allowed to manage, so an
 *     actor can never promote someone to (or above) their own tier
 *   - nobody can change their own role
 */
export async function changeAdministratorRole(input: {
  actorId: string;
  targetId: string;
  newRole: AdminRole;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<AdminResult<{ targetId: string }>> {
  const actor = await db.adminUser.findUnique({ where: { id: input.actorId } });
  if (!actor) return { ok: false, reason: "ACTOR_NOT_FOUND" };
  if (input.targetId === input.actorId) {
    return { ok: false, reason: "SELF_MANAGEMENT" };
  }
  const target = await db.adminUser.findUnique({ where: { id: input.targetId } });
  if (!target) return { ok: false, reason: "TARGET_NOT_FOUND" };
  if (target.role === input.newRole) return { ok: false, reason: "NO_CHANGE" };
  if (!canManageRole(actor.role, target.role)) {
    return { ok: false, reason: "FORBIDDEN_ROLE" };
  }
  if (!canManageRole(actor.role, input.newRole)) {
    return { ok: false, reason: "FORBIDDEN_ROLE" };
  }

  await db.adminUser.update({
    where: { id: target.id },
    data: { role: input.newRole },
    select: { id: true },
  });

  await logAudit({
    actorId: actor.id,
    action: "ADMIN_ROLE_CHANGED",
    entityType: "AdminUser",
    entityId: target.id,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: { from: target.role, to: input.newRole },
  });

  return { ok: true, data: { targetId: target.id } };
}

/**
 * Applies one supported status transition (permission gate lives in the
 * caller). Transition legality is derived from the stored status — never from
 * the client — and DISABLE is the model's "remove access" state; there is no
 * hard delete for administrators (soft-delete readiness everywhere).
 *
 * Protections:
 *   - self-management is always rejected
 *   - `canManageRole` must hold against the target's current role
 *   - the last ACTIVE SUPER_ADMIN can never be suspended/disabled
 */
export async function updateAdministratorStatus(input: {
  actorId: string;
  targetId: string;
  operation: AdministratorStatusOperation;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<
  AdminResult<{ targetId: string; from: AdminStatus; to: AdminStatus }>
> {
  const actor = await db.adminUser.findUnique({ where: { id: input.actorId } });
  if (!actor) return { ok: false, reason: "ACTOR_NOT_FOUND" };
  if (input.targetId === input.actorId) {
    return { ok: false, reason: "SELF_MANAGEMENT" };
  }
  const target = await db.adminUser.findUnique({ where: { id: input.targetId } });
  if (!target) return { ok: false, reason: "TARGET_NOT_FOUND" };
  if (!canManageRole(actor.role, target.role)) {
    return { ok: false, reason: "FORBIDDEN_ROLE" };
  }
  const transition = STATUS_TRANSITIONS[input.operation];
  if (!transition) return { ok: false, reason: "INVALID_OPERATION" };
  if (!transition.from.includes(target.status)) {
    return { ok: false, reason: "INVALID_TRANSITION" };
  }

  // Last-Super-Admin lockout: never allow the final ACTIVE SUPER_ADMIN to be
  // removed from the active pool.
  if (
    target.role === AdminRole.SUPER_ADMIN &&
    target.status === AdminStatus.ACTIVE &&
    transition.to !== AdminStatus.ACTIVE
  ) {
    const activeSuperAdmins = await db.adminUser.count({
      where: { role: AdminRole.SUPER_ADMIN, status: AdminStatus.ACTIVE },
    });
    if (activeSuperAdmins <= 1) return { ok: false, reason: "LAST_SUPER_ADMIN" };
  }

  await db.adminUser.update({
    where: { id: target.id },
    data: { status: transition.to },
    select: { id: true },
  });

  await logAudit({
    actorId: actor.id,
    action: "ADMIN_STATUS_CHANGED",
    entityType: "AdminUser",
    entityId: target.id,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: { from: target.status, to: transition.to },
  });

  return {
    ok: true,
    data: { targetId: target.id, from: target.status, to: transition.to },
  };
}

/**
 * Revokes a single-use invitation that has not yet been accepted or revoked.
 * Only the plaintext state is touched; the raw token is never read, returned
 * or logged. Hierarchy is enforced against the INVITED role.
 */
export async function revokeInvitation(input: {
  actorId: string;
  invitationId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<AdminResult<{ invitationId: string }>> {
  const actor = await db.adminUser.findUnique({ where: { id: input.actorId } });
  if (!actor) return { ok: false, reason: "ACTOR_NOT_FOUND" };
  const invitation = await db.administratorInvitation.findUnique({
    where: { id: input.invitationId },
  });
  if (!invitation) return { ok: false, reason: "INVITATION_NOT_FOUND" };
  if (invitation.acceptedAt) return { ok: false, reason: "ALREADY_ACCEPTED" };
  if (invitation.revokedAt) return { ok: false, reason: "ALREADY_REVOKED" };
  if (!canManageRole(actor.role, invitation.role)) {
    return { ok: false, reason: "FORBIDDEN_ROLE" };
  }

  await db.administratorInvitation.update({
    where: { id: invitation.id },
    data: { revokedAt: new Date() },
    select: { id: true },
  });

  await logAudit({
    actorId: actor.id,
    action: "ADMIN_INVITATION_REVOKED",
    entityType: "AdministratorInvitation",
    entityId: invitation.id,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: { email: invitation.email, role: invitation.role },
  });

  return { ok: true, data: { invitationId: invitation.id } };
}

/**
 * Creates a single-use invitation for a prospective administrator.
 * Returns the plaintext token exactly once (to be delivered out-of-band —
 * email delivery lands in a later phase; nothing here pretends to send mail).
 */
export async function createAdminInvitation(input: {
  actorId: string;
  email: string;
  role: AdminRole;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<
  AdminResult<{
    token: string;
    email: string;
    role: AdminRole;
    expiresAt: Date;
  }>
> {
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, reason: "INVALID_EMAIL" };
  }

  const actor = await db.adminUser.findUnique({ where: { id: input.actorId } });
  if (!actor) return { ok: false, reason: "ACTOR_NOT_FOUND" };
  if (!canManageRole(actor.role, input.role)) {
    return { ok: false, reason: "FORBIDDEN_ROLE" };
  }

  const existingAdmin = await db.adminUser.findUnique({ where: { email } });
  if (existingAdmin) {
    if (existingAdmin.status === AdminStatus.ACTIVE) {
      return { ok: false, reason: "ALREADY_ADMIN" };
    }
    if (existingAdmin.status === AdminStatus.SUSPENDED) {
      return { ok: false, reason: "ADMIN_SUSPENDED" };
    }
    if (existingAdmin.status === AdminStatus.DISABLED) {
      return { ok: false, reason: "ADMIN_DISABLED" };
    }
  }

  const now = new Date();
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + INVITATION_TTL_MS);

  // Invalidate any previously pending invitation for this email address.
  await db.administratorInvitation.updateMany({
    where: {
      email,
      acceptedAt: null,
      revokedAt: null,
    },
    data: { revokedAt: now },
  });

  // Directory placeholder (INVITED) if the person was never an administrator.
  const adminId =
    existingAdmin?.id ??
    (
      await db.adminUser.create({
        data: {
          email,
          name: email,
          role: input.role,
          status: AdminStatus.INVITED,
        },
        select: { id: true },
      })
    ).id;

  await db.administratorInvitation.create({
    data: {
      email,
      role: input.role,
      tokenHash: hashToken(token),
      inviterId: input.actorId,
      expiresAt,
    },
  });

  await logAudit({
    actorId: input.actorId,
    action: "ADMIN_INVITED",
    entityType: "AdministratorInvitation",
    entityId: adminId,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: { email, role: input.role, expiresAt: expiresAt.toISOString() },
  });

  return { ok: true, data: { token, email, role: input.role, expiresAt } };
}

/**
 * Accepts an invitation by proving possession of its plaintext token and
 * matching the invited email to the authenticated Google identity.
 */
export async function acceptInvitation(input: {
  identity: SessionIdentity;
  token: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<AdminResult<{ adminId: string }>> {
  if (!input.token) return { ok: false, reason: "INVALID_TOKEN" };

  const tokenHash = hashToken(input.token);
  const invitation = await db.administratorInvitation.findFirst({
    where: {
      tokenHash,
      revokedAt: null,
      acceptedAt: null,
      expiresAt: { gt: new Date() },
    },
  });

  if (!invitation || !hashesMatch(invitation.tokenHash, tokenHash)) {
    return { ok: false, reason: "INVALID_OR_EXPIRED" };
  }

  const identityEmail = input.identity.email.toLowerCase().trim();
  if (invitation.email.toLowerCase() !== identityEmail) {
    return { ok: false, reason: "EMAIL_MISMATCH" };
  }

  const existing = await db.adminUser.findUnique({
    where: { email: invitation.email },
  });
  if (existing?.status === AdminStatus.SUSPENDED) {
    return { ok: false, reason: "ADMIN_SUSPENDED" };
  }
  if (existing?.status === AdminStatus.DISABLED) {
    return { ok: false, reason: "ADMIN_DISABLED" };
  }

  const admin = await db.adminUser.upsert({
    where: { email: invitation.email },
    update: {
      userId: input.identity.id,
      role: invitation.role,
      status: AdminStatus.ACTIVE,
      acceptedAt: new Date(),
      lastLoginAt: new Date(),
      name: input.identity.name,
      image: input.identity.image,
    },
    create: {
      userId: input.identity.id,
      email: invitation.email,
      name: input.identity.name,
      image: input.identity.image,
      role: invitation.role,
      status: AdminStatus.ACTIVE,
      acceptedAt: new Date(),
      lastLoginAt: new Date(),
    },
  });

  await db.administratorInvitation.update({
    where: { id: invitation.id },
    data: { acceptedAt: new Date() },
  });

  await logAudit({
    actorId: admin.id,
    action: "ADMIN_INVITATION_ACCEPTED",
    entityType: "AdministratorInvitation",
    entityId: admin.id,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
    metadata: { email: invitation.email, role: invitation.role },
  });

  return { ok: true, data: { adminId: admin.id } };
}