"use server";

import { headers } from "next/headers";
import { AdminRole } from "@prisma/client";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest } from "@/lib/auth/audit";
import {
  changeAdministratorRole as changeRoleService,
  updateAdministratorStatus as updateStatusService,
  revokeInvitation as revokeInvitationService,
  type AdministratorStatusOperation,
} from "@/lib/auth/admin-service";

/**
 * Administrators Console mutations.
 *
 * Every action independently re-authenticates the current administrator on the
 * server and requires the permission that maps to the operation, then delegates
 * to the admin service which enforces the role hierarchy, self-management and
 * last-Super-Admin protections. No actor identity, role, status or permission
 * is ever accepted from the client. Audit events are written by the service
 * only after a successful mutation.
 */

export type AdministratorActionState =
  | { ok: true }
  | { ok: false; error: string };

const REASONS: Record<string, string> = {
  ACTOR_NOT_FOUND: "Your access could not be verified. Please sign in again.",
  TARGET_NOT_FOUND: "This administrator no longer exists.",
  SELF_MANAGEMENT: "You cannot change your own access from this screen.",
  FORBIDDEN_ROLE:
    "You can only manage administrator roles ranked below yours.",
  NO_CHANGE: "The role is already set to that value.",
  INVALID_OPERATION: "That action is not recognised.",
  INVALID_TRANSITION:
    "That action is not valid for this administrator's current status.",
  LAST_SUPER_ADMIN:
    "This is the last active Super Administrator. Add or promote another administrator before changing this account.",
  INVITATION_NOT_FOUND: "This invitation no longer exists.",
  ALREADY_ACCEPTED: "This invitation has already been accepted.",
  ALREADY_REVOKED: "This invitation has already been revoked.",
};

function reasonMessage(reason: string): string {
  return REASONS[reason] ?? "The operation could not be completed. Please try again.";
}

function formValue(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

async function requestContext() {
  const requestHeaders = await headers();
  return describeRequest(requestHeaders);
}

/** Change an administrator's role (ADMIN_EDIT). */
export async function changeAdministratorRole(
  formData: FormData,
): Promise<AdministratorActionState> {
  const current = await assertPermission("ADMIN_EDIT");
  if (!current) {
    return { ok: false, error: "You are not authorised to change administrator roles." };
  }

  const targetId = formValue(formData, "targetId");
  if (!targetId) return { ok: false, error: "Missing administrator." };

  const rawRole = formValue(formData, "role").toUpperCase();
  if (!Object.values(AdminRole).includes(rawRole as AdminRole)) {
    return { ok: false, error: "The selected role is not recognised." };
  }

  const result = await changeRoleService({
    actorId: current.admin.id,
    targetId,
    newRole: rawRole as AdminRole,
    ...(await requestContext()),
  });
  if (!result.ok) return { ok: false, error: reasonMessage(result.reason) };
  return { ok: true };
}

/** Permission required per status-management operation. */
const STATUS_PERMISSION: Record<
  AdministratorStatusOperation,
  "ADMIN_SUSPEND" | "ADMIN_REMOVE"
> = {
  SUSPEND: "ADMIN_SUSPEND",
  REACTIVATE: "ADMIN_SUSPEND",
  DISABLE: "ADMIN_REMOVE",
  REINSTATE: "ADMIN_REMOVE",
};

/** Apply a supported status transition (permission per operation). */
export async function updateAdministratorStatus(
  formData: FormData,
): Promise<AdministratorActionState> {
  const rawOperation = formValue(formData, "operation").toUpperCase();
  const permission = STATUS_PERMISSION[rawOperation as AdministratorStatusOperation];
  if (!permission) return { ok: false, error: "That action is not recognised." };

  const current = await assertPermission(permission);
  if (!current) {
    return {
      ok: false,
      error:
        permission === "ADMIN_SUSPEND"
          ? "You are not authorised to suspend administrators."
          : "You are not authorised to change administrator access.",
    };
  }

  const targetId = formValue(formData, "targetId");
  if (!targetId) return { ok: false, error: "Missing administrator." };

  const result = await updateStatusService({
    actorId: current.admin.id,
    targetId,
    operation: rawOperation as AdministratorStatusOperation,
    ...(await requestContext()),
  });
  if (!result.ok) return { ok: false, error: reasonMessage(result.reason) };
  return { ok: true };
}

/** Revoke a pending invitation (ADMIN_INVITE). */
export async function revokeAdminInvitation(
  formData: FormData,
): Promise<AdministratorActionState> {
  const current = await assertPermission("ADMIN_INVITE");
  if (!current) {
    return { ok: false, error: "You are not authorised to manage invitations." };
  }

  const invitationId = formValue(formData, "invitationId");
  if (!invitationId) return { ok: false, error: "Missing invitation." };

  const result = await revokeInvitationService({
    actorId: current.admin.id,
    invitationId,
    ...(await requestContext()),
  });
  if (!result.ok) return { ok: false, error: reasonMessage(result.reason) };
  return { ok: true };
}