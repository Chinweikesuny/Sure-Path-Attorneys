"use server";

import { headers } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { EnquiryStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { sendEnquiryNotifications } from "@/lib/email/enquiry-notifications";
import { ENQUIRY_STATUS_LABEL, ENQUIRY_LIMITS, canTransitionEnquiryStatus, looksLikeSpam } from "@/lib/admin/enquiry-form";
import { createAdminNotifications } from "@/lib/notifications/service";
import { truncateLabel } from "@/lib/notifications/types";
import { sendEnquiryAssignmentEmail } from "@/lib/email/assignment";
import { AdminNotificationType } from "@prisma/client";
import type { EnquiryFormState, PublicEnquiryDraft } from "@/lib/admin/enquiry-form";

/**
 * Enquiries mutations.
 *
 * Public submission: `submitEnquiry` is the ONLY writer to the enquiries table
 * reachable from the public site. It performs authoritative server-side
 * validation and rate limiting before persisting, then runs best-effort email
 * notifications (see `src/lib/email`) that NEVER roll back a persisted enquiry.
 *
 * Admin actions: every action re-resolves the administrator + permission
 * server-side (never trusting the client), validates transitions and writes
 * concise audit events.
 */

// Process-local, in-memory rate limits (same caveat as `src/lib/rate-limit`:
// this is NOT distributed — move to a shared store for multi-instance prod).
const ENQUIRY_PER_IP_LIMIT = 10;
const ENQUIRY_PER_IP_WINDOW_MS = 60 * 60 * 1000;
const ENQUIRY_PER_EMAIL_LIMIT_DEFAULT = 5;
const ENQUIRY_PER_EMAIL_WINDOW_MS = 24 * 60 * 60 * 1000;

const NOTE_LIMIT = 4000;

function nonEmpty(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

function nullable(formData: FormData, key: string): string | null {
  const value = nonEmpty(formData, key);
  return value || null;
}

function parseDraft(formData: FormData): PublicEnquiryDraft {
  return {
    name: nonEmpty(formData, "name"),
    email: nonEmpty(formData, "email"),
    phone: nullable(formData, "phone"),
    subject: nullable(formData, "subject"),
    message: nonEmpty(formData, "message"),
  };
}

type Translate = (key: string, values?: Record<string, string | number | Date>) => string;

function validateDraft(draft: PublicEnquiryDraft, t: Translate): EnquiryFormState | null {
  const fieldErrors: NonNullable<EnquiryFormState["fieldErrors"]> = {};

  if (!draft.name) fieldErrors.name = t("enquiry.nameRequired");
  else if (draft.name.length > ENQUIRY_LIMITS.name)
    fieldErrors.name = t("enquiry.nameTooLong", { max: ENQUIRY_LIMITS.name });

  if (!draft.email) fieldErrors.email = t("enquiry.emailRequired");
  else if (draft.email.length > ENQUIRY_LIMITS.email)
    fieldErrors.email = t("enquiry.emailTooLong", { max: ENQUIRY_LIMITS.email });
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email))
    fieldErrors.email = t("enquiry.emailInvalid");

  if (draft.phone && draft.phone.length > ENQUIRY_LIMITS.phone)
    fieldErrors.phone = t("enquiry.phoneTooLong", { max: ENQUIRY_LIMITS.phone });

  if (draft.subject && draft.subject.length > ENQUIRY_LIMITS.subject)
    fieldErrors.subject = t("enquiry.subjectTooLong", { max: ENQUIRY_LIMITS.subject });

  if (!draft.message) fieldErrors.message = t("enquiry.messageRequired");
  else if (draft.message.length > ENQUIRY_LIMITS.message)
    fieldErrors.message = t("enquiry.messageTooLong", { max: ENQUIRY_LIMITS.message });

  if (Object.keys(fieldErrors).length > 0) {
    return { error: t("enquiry.fixFields"), fieldErrors };
  }
  return null;
}

/**
 * Very conservative automatic spam heuristic — see `enquiry-form.ts`. A
 * submission is only auto-marked SPAM (still persisted, recoverable, never
 * destroyed) when it BOTH contains an unsolicited URL AND a classic spam
 * keyword. Genuine legal enquiries that merely mention a link or a common word
 * are not affected, and the result is always overridable by an administrator.
 */

function isMissingRecord(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
}

async function requestContext() {
  const requestHeaders = await headers();
  return describeRequest(requestHeaders);
}

async function logCtx(adminId: string) {
  const { ipAddress, userAgent } = await requestContext();
  return { actorId: adminId, ipAddress, userAgent };
}

/** Public submission. Persists the enquiry, then best-effort notifications. */
export async function submitEnquiry(
  _prev: EnquiryFormState,
  formData: FormData,
): Promise<EnquiryFormState> {
  const draft = parseDraft(formData);
  const t = await getTranslations("validation");
  const validation = validateDraft(draft, t);
  if (validation) return validation;

  const requestHeaders = await headers();
  const ip = clientIp(requestHeaders);

  const ipLimit = await consumeRateLimit(`enquiry:ip:${ip}`, {
    limit: ENQUIRY_PER_IP_LIMIT,
    windowMs: ENQUIRY_PER_IP_WINDOW_MS,
  });
  if (!ipLimit.ok) {
    return {
      error: t("enquiry.ipLimitError"),
      fieldErrors: { form: t("enquiry.ipLimitField") },
    };
  }

  const emailLimitValue =
    Number.parseInt(process.env.RATE_LIMIT_EMAIL?.trim() ?? "", 10) || ENQUIRY_PER_EMAIL_LIMIT_DEFAULT;
  const emailLimit = await consumeRateLimit(`enquiry:email:${draft.email.toLowerCase()}`, {
    limit: emailLimitValue,
    windowMs: ENQUIRY_PER_EMAIL_WINDOW_MS,
  });
  if (!emailLimit.ok) {
    return {
      error: t("enquiry.emailLimitError"),
      fieldErrors: { form: t("enquiry.emailLimitField") },
    };
  }

  const status: EnquiryStatus = looksLikeSpam(draft) ? "SPAM" : "NEW";

  let enquiry;
  try {
    enquiry = await db.enquiry.create({
      data: {
        name: draft.name,
        email: draft.email,
        phone: draft.phone,
        subject: draft.subject,
        message: draft.message,
        status,
        source: "website",
      },
      select: { id: true, createdAt: true },
    });
  } catch (error) {
    console.error("[enquiries] failed to persist public enquiry", error);
    return { error: t("enquiry.failed") };
  }

  // Best-effort notification pass. A failure here must NEVER roll back the
  // enquiry or surface provider details to the public.
  if (status !== "SPAM") {
    try {
      await sendEnquiryNotifications(
        {
          enquiryId: enquiry.id,
          name: draft.name,
          email: draft.email,
          phone: draft.phone,
          subject: draft.subject,
          message: draft.message,
          createdAt: enquiry.createdAt,
        },
        await getLocale(),
      );
    } catch (error) {
      console.error("[enquiries] notification pass failed unexpectedly", error);
    }
  } else {
    console.info("[enquiries] auto-marked spam; notification skipped", {
      enquiryId: enquiry.id,
    });
  }

  return { ok: true };
}

function isEnquiryStatus(value: string): value is EnquiryStatus {
  return Object.values(EnquiryStatus).includes(value as EnquiryStatus);
}

/** Update an enquiry's status with workflow validation (ENQUIRY_MANAGE). */
export async function updateEnquiryStatus(
  enquiryId: string,
  newStatus: string,
): Promise<{ ok?: boolean; error?: string }> {
  const current = await assertPermission("ENQUIRY_MANAGE");
  if (!current) return { error: "You are not authorised to manage enquiries." };
  if (!isEnquiryStatus(newStatus)) return { error: "Invalid enquiry status." };

  const existing = await db.enquiry.findUnique({
    where: { id: enquiryId },
    select: { id: true, status: true },
  });
  if (!existing) return { error: "This enquiry no longer exists." };

  if (!canTransitionEnquiryStatus(existing.status, newStatus)) {
    return {
      error: `This enquiry cannot move from ${ENQUIRY_STATUS_LABEL[existing.status]} to ${ENQUIRY_STATUS_LABEL[newStatus]}.`,
    };
  }

  const ctx = await logCtx(current.admin.id);

  try {
    await db.enquiry.update({
      where: { id: enquiryId },
      data: {
        status: newStatus,
        ...(newStatus === "RESPONDED" ? { respondedAt: new Date() } : {}),
        ...(newStatus === "CLOSED" ? { closedAt: new Date() } : {}),
      },
    });

    await logAudit({
      ...ctx,
      action: "ENQUIRY_STATUS_CHANGED",
      entityType: "Enquiry",
      entityId: enquiryId,
      metadata: { from: existing.status, to: newStatus },
    });

    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This enquiry no longer exists." };
    }
    return { error: "The enquiry status could not be updated." };
  }
}

/** Assign (or clear) an enquiry's responsible administrator (ENQUIRY_MANAGE). */
export async function assignEnquiry(
  enquiryId: string,
  adminId: string,
): Promise<{ ok?: boolean; error?: string }> {
  const current = await assertPermission("ENQUIRY_MANAGE");
  if (!current) return { error: "You are not authorised to manage enquiries." };

  const existing = await db.enquiry.findUnique({
    where: { id: enquiryId },
    select: { id: true, assignedToId: true, name: true },
  });
  if (!existing) return { error: "This enquiry no longer exists." };

  const target = adminId
    ? await db.adminUser.findFirst({
        where: { id: adminId, status: "ACTIVE" },
        select: { id: true, name: true, role: true, email: true },
      })
    : null;
  if (adminId && !target) {
    return { error: "That administrator is not available for assignment." };
  }

  const ctx = await logCtx(current.admin.id);
  const assignedChanged = existing.assignedToId !== adminId;

  try {
    await db.enquiry.update({
      where: { id: enquiryId },
      data: { assignedToId: adminId || null },
    });

    await logAudit({
      ...ctx,
      action: "ENQUIRY_ASSIGNED",
      entityType: "Enquiry",
      entityId: enquiryId,
      metadata: {
        from: existing.assignedToId ?? null,
        to: adminId || null,
      },
    });

    // Attention layer: only when the assignment actually changed, and only to
    // the newly assigned administrator. Best-effort — never able to roll the
    // assignment back.
    if (assignedChanged && target) {
      try {
        await createAdminNotifications({
          type: AdminNotificationType.ENQUIRY_ASSIGNED,
          entityType: "Enquiry",
          entityId: enquiryId,
          toAdminIds: [target.id],
          payload: {
            type: AdminNotificationType.ENQUIRY_ASSIGNED,
            enquiryId,
            name: truncateLabel(existing.name, 80),
            assignedByName: current.admin.name,
            assignedToName: truncateLabel(target.name, 80),
          },
          eventKey: `enquiry-assignment:${enquiryId}`,
        });
      } catch (error) {
        console.error("[enquiries] assignment notification failed", error);
      }

      try {
        await sendEnquiryAssignmentEmail({
          to: target.email,
          enquiryId,
          name: truncateLabel(existing.name, 80),
          assignedByName: current.admin.name,
          assignedToName: truncateLabel(target.name, 80),
          assignedAt: new Date(),
        });
      } catch (error) {
        console.error("[enquiries] assignment email failed unexpectedly", error);
      }
    }

    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This enquiry no longer exists." };
    }
    return { error: "The assignment could not be saved." };
  }
}

/** Add an internal note to an enquiry (ENQUIRY_MANAGE). Never public. */
export async function addEnquiryNote(
  enquiryId: string,
  body: string,
): Promise<{ ok?: boolean; error?: string }> {
  const current = await assertPermission("ENQUIRY_MANAGE");
  if (!current) return { error: "You are not authorised to add notes to enquiries." };

  const trimmed = (body ?? "").trim();
  if (!trimmed) return { error: "A note cannot be empty." };
  if (trimmed.length > NOTE_LIMIT) {
    return { error: `Notes are limited to ${NOTE_LIMIT} characters.` };
  }

  const existing = await db.enquiry.findUnique({
    where: { id: enquiryId },
    select: { id: true },
  });
  if (!existing) return { error: "This enquiry no longer exists." };

  const ctx = await logCtx(current.admin.id);

  try {
    const note = await db.enquiryNote.create({
      data: { enquiryId, authorId: current.admin.id, body: trimmed },
      select: { id: true },
    });

    await logAudit({
      ...ctx,
      action: "ENQUIRY_NOTE_ADDED",
      entityType: "Enquiry",
      entityId: enquiryId,
      metadata: { noteId: note.id },
    });

    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This enquiry no longer exists." };
    }
    return { error: "The note could not be saved." };
  }
}

/** Set (or clear) an enquiry's follow-up reminder date (ENQUIRY_MANAGE).
 *  Informational only — nothing is scheduled or emailed from here. */
export async function setEnquiryFollowUp(
  enquiryId: string,
  followUpAt: string,
): Promise<{ ok?: boolean; error?: string }> {
  const current = await assertPermission("ENQUIRY_MANAGE");
  if (!current) return { error: "You are not authorised to manage enquiries." };

  const existing = await db.enquiry.findUnique({
    where: { id: enquiryId },
    select: { id: true, followUpAt: true },
  });
  if (!existing) return { error: "This enquiry no longer exists." };

  const trimmed = (followUpAt ?? "").trim();
  let next: Date | null = null;
  if (trimmed) {
    const parsed = new Date(trimmed);
    if (Number.isNaN(parsed.getTime())) {
      return { error: "Please choose a valid follow-up date." };
    }
    next = parsed;
  }

  const ctx = await logCtx(current.admin.id);

  try {
    await db.enquiry.update({
      where: { id: enquiryId },
      data: { followUpAt: next },
    });

    await logAudit({
      ...ctx,
      action: "ENQUIRY_FOLLOW_UP_SET",
      entityType: "Enquiry",
      entityId: enquiryId,
      metadata: {
        from: existing.followUpAt ? existing.followUpAt.toISOString() : null,
        to: next ? next.toISOString() : null,
      },
    });

    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This enquiry no longer exists." };
    }
    return { error: "The follow-up date could not be saved." };
  }
}

/** Record when an enquiry was last contacted (ENQUIRY_MANAGE). */
export async function setEnquiryLastContacted(
  enquiryId: string,
  at: string,
): Promise<{ ok?: boolean; error?: string }> {
  const current = await assertPermission("ENQUIRY_MANAGE");
  if (!current) return { error: "You are not authorised to manage enquiries." };

  const existing = await db.enquiry.findUnique({
    where: { id: enquiryId },
    select: { id: true, lastContactedAt: true },
  });
  if (!existing) return { error: "This enquiry no longer exists." };

  const trimmed = (at ?? "").trim();
  const next = new Date(trimmed);
  if (!trimmed || Number.isNaN(next.getTime())) {
    return { error: "Please provide a valid contact timestamp." };
  }

  const ctx = await logCtx(current.admin.id);

  try {
    await db.enquiry.update({
      where: { id: enquiryId },
      data: { lastContactedAt: next },
    });

    await logAudit({
      ...ctx,
      action: "ENQUIRY_LAST_CONTACTED_SET",
      entityType: "Enquiry",
      entityId: enquiryId,
      metadata: {
        from: existing.lastContactedAt ? existing.lastContactedAt.toISOString() : null,
        to: next.toISOString(),
      },
    });

    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This enquiry no longer exists." };
    }
    return { error: "The contact timestamp could not be saved." };
  }
}

/** Permanently delete an enquiry and its notes (ENQUIRY_DELETE). Deliberate. */
export async function deleteEnquiry(
  enquiryId: string,
): Promise<{ ok?: boolean; error?: string }> {
  const current = await assertPermission("ENQUIRY_DELETE");
  if (!current) return { error: "You are not authorised to delete enquiries." };

  const existing = await db.enquiry.findUnique({
    where: { id: enquiryId },
    select: { id: true, name: true },
  });
  if (!existing) return { error: "This enquiry no longer exists." };

  const ctx = await logCtx(current.admin.id);

  try {
    await db.enquiry.delete({ where: { id: enquiryId } });

    await logAudit({
      ...ctx,
      action: "ENQUIRY_DELETED",
      entityType: "Enquiry",
      entityId: enquiryId,
      metadata: { name: existing.name },
    });

    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This enquiry no longer exists." };
    }
    return { error: "The enquiry could not be deleted." };
  }
}