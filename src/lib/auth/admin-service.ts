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
 * Administrator provisioning services: Super Admin bootstrap and invitations.
 *
 * These are the ONLY two ways an `AdminUser` row is created, which is what
 * turns an authenticated Google identity into an administrator. Email is never
 * hard-coded; identities come from the authenticated session at runtime.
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