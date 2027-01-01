"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";
import { assertAdmin } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { hashPassword, passwordPolicyError, verifyPassword } from "@/lib/auth/password";
import { generateToken, hashToken } from "@/lib/auth/tokens";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { isEmailConfigured, sendEmail } from "@/lib/email";
import { siteConfig } from "@/lib/site";
import {
  GENERIC_RESET_ERROR,
  RESET_REQUEST_MESSAGE,
  type SecurityFormState,
} from "@/lib/admin/security-form";

/**
 * Administrator password mutations (Phase 16).
 *
 * Self-service (set / change) is gated by `assertAdmin()` — any ACTIVE
 * administrator. Passwords are hashed with the Better Auth-compatible scrypt
 * KDF (`salt:key`) so they verify through `POST /sign-in/email`. All mutations
 * are single-use guarded, never log the password/token, and write the
 * corresponding audit events. The forgot/reset flows are unauthenticated and
 * deliberately anti-enumeration: they never reveal whether an address is an
 * administrator.
 */

const RESET_IDENTIFIER_PREFIX = "admin-password-reset:";
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const FORGOT_LIMIT = 5;
const FORGOT_WINDOW_MS = 60 * 60 * 1000;
const RESET_LIMIT = 10;
const RESET_WINDOW_MS = 60 * 60 * 1000;

/** Local credential issuer — must exactly match Better Auth's `createLocalAccountIssuer("credential")`. */
const CREDENTIAL_ISSUER = "local:credential";

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function get(formData: FormData, key: string): string {
  return formData.get(key)?.toString() ?? "";
}

function policyErrors(
  newPassword: string,
  confirmPassword: string,
): { newPassword?: string; confirmPassword?: string } {
  const message = passwordPolicyError(newPassword, confirmPassword);
  if (!message) return {};
  if (newPassword !== confirmPassword) return { confirmPassword: message };
  return { newPassword: message };
}

async function requestContext() {
  const requestHeaders = await headers();
  return describeRequest(requestHeaders);
}

/**
 * Set a password for the current administrator (shown only when no credential
 * Account exists). No "current password" is required: the caller is already an
 * authenticated, ACTIVE administrator. The current session is kept.
 */
export async function setAdminPassword(
  _prev: SecurityFormState,
  formData: FormData,
): Promise<SecurityFormState> {
  const admin = await assertAdmin();
  if (!admin) {
    return { error: "Your session is no longer valid. Please sign in again." };
  }

  const newPassword = get(formData, "newPassword");
  const confirmPassword = get(formData, "confirmPassword");
  const fieldErrors = policyErrors(newPassword, confirmPassword);
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors };

  const existing = await db.account.findFirst({
    where: { userId: admin.user.id, providerId: "credential" },
    select: { id: true, password: true },
  });
  if (existing?.password) {
    return { error: "A password is already set for your account." };
  }

  const hashed = await hashPassword(newPassword);
  const { ipAddress, userAgent } = await requestContext();

  try {
    if (existing) {
      await db.account.update({
        where: { id: existing.id },
        data: { password: hashed },
      });
    } else {
      await db.account.create({
        data: {
          userId: admin.user.id,
          providerId: "credential",
          issuer: CREDENTIAL_ISSUER,
          accountId: admin.user.id,
          password: hashed,
        },
      });
    }

    await logAudit({
      actorId: admin.admin.id,
      action: "PASSWORD_SET",
      entityType: "AdminUser",
      entityId: admin.admin.id,
      ipAddress,
      userAgent,
    });
    return { ok: true };
  } catch (error) {
    console.error("[security] failed to set administrator password", error);
    return { error: "The password could not be saved. Please try again." };
  }
}

/**
 * Change the current administrator's password. Requires the current password,
 * rejects an unchanged password, and revokes every OTHER session for the
 * administrator while keeping the current one open.
 */
export async function changeAdminPassword(
  _prev: SecurityFormState,
  formData: FormData,
): Promise<SecurityFormState> {
  const admin = await assertAdmin();
  if (!admin) {
    return { error: "Your session is no longer valid. Please sign in again." };
  }

  const currentPassword = get(formData, "currentPassword");
  const newPassword = get(formData, "newPassword");
  const confirmPassword = get(formData, "confirmPassword");
  const fieldErrors = policyErrors(newPassword, confirmPassword);
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors };

  const account = await db.account.findFirst({
    where: { userId: admin.user.id, providerId: "credential" },
    select: { id: true, password: true },
  });
  if (!account?.password) {
    return { error: "You do not have a password to change yet. Set one first." };
  }
  if (!(await verifyPassword(account.password, currentPassword))) {
    return { fieldErrors: { currentPassword: "The current password is incorrect." } };
  }
  if (await verifyPassword(account.password, newPassword)) {
    return {
      fieldErrors: { newPassword: "The new password must be different from your current password." },
    };
  }

  const hashed = await hashPassword(newPassword);
  const session = await auth.api.getSession({ headers: await headers() });
  const currentSessionId = session?.session?.id ?? null;
  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction([
      db.account.update({ where: { id: account.id }, data: { password: hashed } }),
      db.session.deleteMany({
        where: {
          userId: admin.user.id,
          ...(currentSessionId ? { NOT: { id: currentSessionId } } : {}),
        },
      }),
    ]);

    await logAudit({
      actorId: admin.admin.id,
      action: "PASSWORD_CHANGED",
      entityType: "AdminUser",
      entityId: admin.admin.id,
      ipAddress,
      userAgent,
    });
    return { ok: true };
  } catch (error) {
    console.error("[security] failed to change administrator password", error);
    return { error: "The password could not be changed. Please try again." };
  }
}

/**
 * Request a password-reset email. Unauthenticated and anti-enumeration: a
 * malformed or unknown address still resolves to the same generic success
 * message and request is rate limited per IP and per email. Deliberately no
 * audit event (PASSWORD_RESET_REQUESTED does not exist) so account existence
 * never seeps into the audit trail.
 */
export async function requestAdminPasswordReset(
  _prev: SecurityFormState,
  formData: FormData,
): Promise<SecurityFormState> {
  const requestHeaders = await headers();
  const ip = clientIp(requestHeaders);

  const ipLimit = await consumeRateLimit(`admin-password-reset:request:ip:${ip}`, {
    limit: FORGOT_LIMIT,
    windowMs: FORGOT_WINDOW_MS,
  });
  if (!ipLimit.ok) {
    return { error: "Too many requests. Please try again later." };
  }

  const email = get(formData, "email").trim().toLowerCase();
  if (!SIMPLE_EMAIL_RE.test(email)) {
    return { ok: true, message: RESET_REQUEST_MESSAGE };
  }

  const emailLimit = await consumeRateLimit(`admin-password-reset:request:email:${email}`, {
    limit: FORGOT_LIMIT,
    windowMs: FORGOT_WINDOW_MS,
  });
  if (!emailLimit.ok) {
    return { error: "Too many requests for this address. Please try again later." };
  }

  // The reset link is only issued to a User linked to an ACTIVE AdminUser.
  // Nothing here ever creates or modifies AdminUser rows.
  const accountTarget = await db.user.findUnique({
    where: { email },
    include: { adminProfile: { select: { id: true, status: true } } },
  });
  const eligibleAdminId =
    accountTarget?.adminProfile?.status === "ACTIVE" ? accountTarget.adminProfile.id : null;

  if (!accountTarget || !eligibleAdminId) {
    // Keep CPU/timing uniform with the happy path; nothing is persisted.
    const dummyToken = generateToken(32);
    hashToken(dummyToken);
    return { ok: true, message: RESET_REQUEST_MESSAGE };
  }

  const token = generateToken(32);
  const tokenHash = hashToken(token);

  try {
    await db.$transaction([
      // A newer request supersedes any outstanding reset for this user.
      db.verification.deleteMany({
        where: { identifier: { startsWith: RESET_IDENTIFIER_PREFIX }, value: accountTarget.id },
      }),
      db.verification.create({
        data: {
          identifier: `${RESET_IDENTIFIER_PREFIX}${tokenHash}`,
          value: accountTarget.id,
          expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        },
      }),
    ]);

    const resetUrl = `${siteConfig.url.replace(/\/$/, "")}/admin/reset-password/${token}`;
    const sendResult = await sendEmail({
      to: [accountTarget.email],
      subject: "Reset your administrator password — Sure Path Attorneys",
      text:
        `You requested to reset the password for your Sure Path Attorneys administrator account.\n\n` +
        `Open the link below within 30 minutes to choose a new password:\n\n${resetUrl}\n\n` +
        `The link works once. If you did not request this, you can safely ignore this email and your current password stays unchanged.\n`,
    });

    if (!sendResult.ok && isEmailConfigured()) {
      console.error(
        `[security] password reset email rejected for ${accountTarget.email}: ${sendResult.error}`,
      );
    }
  } catch (error) {
    console.error("[security] failed to store password reset token", error);
  }

  return { ok: true, message: RESET_REQUEST_MESSAGE };
}

/**
 * Complete a password reset. Unauthenticated; consumes the single-use token
 * atomically, replaces the credential (creating it if the administrator had
 * only a Google login), and revokes ALL of the administrator's sessions.
 * Actor is null by design — there is no session yet. Tokens are never
 * persisted, logged or audited (only their SHA-256 is stored/looked up).
 */
export async function completeAdminPasswordReset(
  _prev: SecurityFormState,
  formData: FormData,
): Promise<SecurityFormState> {
  const requestHeaders = await headers();
  const ip = clientIp(requestHeaders);

  const ipLimit = await consumeRateLimit(`admin-password-reset:complete:ip:${ip}`, {
    limit: RESET_LIMIT,
    windowMs: RESET_WINDOW_MS,
  });
  if (!ipLimit.ok) {
    return { error: "Too many attempts. Please try again later." };
  }

  const token = get(formData, "token");
  if (!token || token.length < 20) {
    return { error: GENERIC_RESET_ERROR };
  }

  const tokenLimit = await consumeRateLimit(`admin-password-reset:complete:tokens:${hashToken(token)}`, {
    limit: RESET_LIMIT,
    windowMs: RESET_WINDOW_MS,
  });
  if (!tokenLimit.ok) {
    return { error: "Too many attempts for this link. Please try again later." };
  }

  const newPassword = get(formData, "newPassword");
  const confirmPassword = get(formData, "confirmPassword");
  const fieldErrors = policyErrors(newPassword, confirmPassword);
  if (Object.keys(fieldErrors).length > 0) return { fieldErrors };

  const tokenHash = hashToken(token);
  const record = await db.verification.findFirst({
    where: { identifier: `${RESET_IDENTIFIER_PREFIX}${tokenHash}` },
  });
  if (!record || record.expiresAt <= new Date()) {
    return { error: GENERIC_RESET_ERROR };
  }

  const hashed = await hashPassword(newPassword);
  const { ipAddress, userAgent } = await requestContext();

  try {
    const outcome = await db.$transaction(async (tx) => {
      const consumed = await tx.verification.deleteMany({ where: { id: record.id } });
      if (consumed.count === 0) return "consumed";

      // Eligibility is a User linked to an ACTIVE AdminUser. AdminUser rows are
      // never created here — recovery only ever serves existing administrators.
      const target = await tx.user.findUnique({
        where: { id: record.value },
        include: { adminProfile: { select: { id: true, status: true } } },
      });
      if (!target?.adminProfile || target.adminProfile.status !== "ACTIVE") {
        return "ineligible";
      }

      const credential = await tx.account.findFirst({
        where: { userId: target.id, providerId: "credential" },
        select: { id: true },
      });
      if (credential) {
        await tx.account.update({
          where: { id: credential.id },
          data: { password: hashed },
        });
      } else {
        await tx.account.create({
          data: {
            userId: target.id,
            providerId: "credential",
            issuer: CREDENTIAL_ISSUER,
            accountId: target.id,
            password: hashed,
          },
        });
      }

      // A completed reset invalidates every session (change keeps the current
      // session; reset is strict — the administrator signs in again).
      await tx.session.deleteMany({ where: { userId: target.id } });
      return target.adminProfile.id;
    });

    if (outcome === "consumed") return { error: GENERIC_RESET_ERROR };
    if (outcome === "ineligible") {
      return { error: GENERIC_RESET_ERROR };
    }

    await logAudit({
      action: "PASSWORD_RESET_COMPLETED",
      entityType: "AdminUser",
      entityId: outcome as string,
      ipAddress,
      userAgent,
    });
    return { ok: true };
  } catch (error) {
    console.error("[security] failed to complete password reset", error);
    return { error: "The password could not be reset. Please try again." };
  }
}