import { db } from "@/lib/db";
import { logAudit } from "@/lib/auth/audit";

/**
 * Authorization hooks run inside Better Auth's lifecycle.
 *
 * The security boundary for "who may hold an auth identity":
 *   - A Google account is allowed to create an auth identity ONLY when
 *       a) no administrator exists yet (bootstrap window), or
 *       b) the account email belongs to an ACTIVE or INVITED AdminUser, or
 *       c) the account email has a pending, unexpired invitation.
 *   - A successfully authenticated Google account is NOT automatically an
 *     administrator. Admin rights exist only on the `AdminUser` row, which is
 *     created exclusively by the bootstrap flow or an invitation acceptance.
 */

export async function authorizeUserCreation(user: {
  email?: string | null;
}): Promise<boolean> {
  const email = (user.email ?? "").trim().toLowerCase();
  if (!email) return false;

  const now = new Date();

  // Bootstrap window: until at least one active administrator exists, we allow
  // a Google identity to be recorded (needed so the bootstrap page can see
  // who is claiming the bootstrap token). The identity alone grants nothing.
  const existingActive = await db.adminUser.count({
    where: { OR: [{ role: "SUPER_ADMIN" }, { status: "ACTIVE" }] },
  });
  if (existingActive === 0) return true;

  // Authorized directory entry (existing administrator, active or invited).
  const admin = await db.adminUser.findUnique({ where: { email } });
  if (admin && (admin.status === "ACTIVE" || admin.status === "INVITED")) {
    return true;
  }

  // Pending invitation.
  const invitation = await db.administratorInvitation.findFirst({
    where: {
      email,
      revokedAt: null,
      acceptedAt: null,
      expiresAt: { gt: now },
    },
  });
  if (invitation) return true;

  // Unknown Google account: reject identity creation (no self-registration).
  return false;
}

/** Records `lastLoginAt` and an audit entry after a session is created. */
export async function onSessionCreated(session: {
  userId: string;
}): Promise<void> {
  try {
    const user = await db.user.findUnique({
      where: { id: session.userId },
      select: { id: true, email: true },
    });
    if (!user) return;

    const admin = await db.adminUser.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    if (!admin) return;

    await db.adminUser.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    await logAudit({
      actorId: admin.id,
      action: "ADMIN_SIGN_IN",
      entityType: "AdminUser",
      entityId: admin.id,
    });
  } catch (error) {
    // Never let the auth lifecycle fail because bookkeeping errored.
    console.error("[auth] session-created bookkeeping failed", error);
  }
}

/** Records an audit entry when a session is destroyed (sign-out / rotation). */
export async function onSessionDeleted(session: { userId: string }): Promise<void> {
  try {
    // Resolve the actor from the persistent user identity, never from the
    // (now-deleted) session row, so the audit trail stays truthful.
    const admin = await db.adminUser.findFirst({
      where: { userId: session.userId },
      select: { id: true },
    });
    if (!admin) return;

    await logAudit({
      actorId: admin.id,
      action: "ADMIN_SIGN_OUT",
      entityType: "AdminUser",
      entityId: admin.id,
    });
  } catch (error) {
    console.error("[auth] session-deleted bookkeeping failed", error);
  }
}