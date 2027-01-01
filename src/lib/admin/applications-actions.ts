"use server";

import { headers } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { ApplicationStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { APP_LIMITS } from "@/lib/app-limits";
import { ingestApplicationCv } from "@/lib/storage/cv";
import { deleteObject } from "@/lib/storage";
import { createAdminNotifications, activeAdminIdsWithPermission } from "@/lib/notifications/service";
import { truncateLabel } from "@/lib/notifications/types";
import { sendApplicationNotifications } from "@/lib/email/applications";
import { AdminNotificationType } from "@prisma/client";
import type { ApplicationFormState, ApplicationDraft } from "@/lib/admin/application-form";

/** Public CV ingestion guard: at most 5 CV uploads per 15 minutes per client. */
const CV_SUBMISSION_LIMIT = 5;
const CV_SUBMISSION_WINDOW_MS = 15 * 60 * 1000;

/** Whole-application submission guards: per-IP and per-email. */
const APPLICATION_PER_IP_LIMIT = 10;
const APPLICATION_PER_IP_WINDOW_MS = 60 * 60 * 1000;
const APPLICATION_PER_EMAIL_LIMIT = 5;
const APPLICATION_PER_EMAIL_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Application CMS mutations.
 *
 * Status updates for job applications. Every action re-validates the
 * administrator and permission on the server, writes audit events.
 */

function nonEmpty(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

function nullable(formData: FormData, key: string): string | null {
  const value = nonEmpty(formData, key);
  return value || null;
}

function parseApplicationDraft(formData: FormData): ApplicationDraft {
  const cvEntry = formData.get("cv");
  const cv = cvEntry instanceof File && cvEntry.size > 0 ? cvEntry : null;
  return {
    jobId: nonEmpty(formData, "jobId"),
    fullName: nonEmpty(formData, "fullName"),
    email: nonEmpty(formData, "email"),
    phone: nullable(formData, "phone"),
    coverLetter: nullable(formData, "coverLetter"),
    cv,
  };
}

type Translate = (key: string, values?: Record<string, string | number | Date>) => string;

function validateApplicationDraft(draft: ApplicationDraft, t: Translate): ApplicationFormState | null {
  const fieldErrors: NonNullable<ApplicationFormState["fieldErrors"]> = {};
  const limits = APP_LIMITS.application;

  if (!draft.jobId) fieldErrors.jobId = t("application.jobRequired");
  if (!draft.fullName) fieldErrors.fullName = t("application.nameRequired");
  else if (draft.fullName.length > limits.fullName)
    fieldErrors.fullName = t("application.nameTooLong", { max: limits.fullName });
  if (!draft.email) fieldErrors.email = t("application.emailRequired");
  else if (draft.email.length > limits.email)
    fieldErrors.email = t("application.emailTooLong", { max: limits.email });
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email))
    fieldErrors.email = t("application.emailInvalid");
  if (draft.phone && draft.phone.length > limits.phone)
    fieldErrors.phone = t("application.phoneTooLong", { max: limits.phone });
  if (draft.coverLetter && draft.coverLetter.length > limits.coverLetter)
    fieldErrors.coverLetter = t("application.coverLetterTooLong", { max: limits.coverLetter.toLocaleString() });

  if (Object.keys(fieldErrors).length > 0) {
    return { error: t("application.fixFields"), fieldErrors };
  }
  return null;
}

function isMissingRecord(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
}

async function requestContext() {
  const requestHeaders = await headers();
  return describeRequest(requestHeaders);
}

/** Submit a public job application. */
export async function submitApplication(
  _prev: ApplicationFormState,
  formData: FormData,
): Promise<ApplicationFormState> {
  const draft = parseApplicationDraft(formData);
  const t = await getTranslations("validation");
  const validation = validateApplicationDraft(draft, t);
  if (validation) return validation;

  const requestHeaders = await headers();
  const ip = clientIp(requestHeaders);

  const ipLimit = await consumeRateLimit(`application:ip:${ip}`, {
    limit: APPLICATION_PER_IP_LIMIT,
    windowMs: APPLICATION_PER_IP_WINDOW_MS,
  });
  if (!ipLimit.ok) {
    return {
      error: t("application.ipLimitError", { count: Math.ceil(ipLimit.retryAfterSeconds / 60) }),
    };
  }

  const emailLimit = await consumeRateLimit(`application:email:${draft.email.toLowerCase()}`, {
    limit: APPLICATION_PER_EMAIL_LIMIT,
    windowMs: APPLICATION_PER_EMAIL_WINDOW_MS,
  });
  if (!emailLimit.ok) {
    return {
      error: t("application.emailLimitError"),
    };
  }

  // Verify the job exists and is published
  const job = await db.job.findUnique({
    where: { id: draft.jobId },
    select: { id: true, status: true, title: true },
  });
  if (!job) return { fieldErrors: { jobId: t("application.jobMissing") } };
  if (job.status !== "PUBLISHED") {
    return { fieldErrors: { jobId: t("application.jobClosed") } };
  }

  let cvMediaId: string | null = null;
  let ingested: { mediaId: string; objectKey: string } | null = null;
  if (draft.cv) {
    const cvRateLimit = await consumeRateLimit(`cv-submit:${ip}`, {
      limit: CV_SUBMISSION_LIMIT,
      windowMs: CV_SUBMISSION_WINDOW_MS,
    });
    if (!cvRateLimit.ok) {
      return {
        fieldErrors: {
          cv: t("application.cvLimitError", { count: Math.ceil(cvRateLimit.retryAfterSeconds / 60) }),
        },
      };
    }

    const result = await ingestApplicationCv(draft.cv);
    if (!result.ok) {
      const notifications: Record<string, string> = {
        "not-pdf": t("application.cvNotPdf"),
        "too-large": t("application.cvTooLarge"),
        "store-failed": t("application.cvStoreFailed"),
        "save-failed": t("application.cvSaveFailed"),
      };
      return { fieldErrors: { cv: notifications[result.code] } };
    }
    ingested = { mediaId: result.mediaId, objectKey: result.objectKey };
    cvMediaId = ingested.mediaId;
  }

  try {
    const created = await db.jobApplication.create({
      data: {
        jobId: draft.jobId,
        fullName: draft.fullName,
        email: draft.email,
        phone: draft.phone,
        coverLetter: draft.coverLetter,
        cvMediaId,
        status: "SUBMITTED",
      },
      select: { id: true },
    });

    // Best-effort attention layer: notification + email pass run AFTER the
    // application is safely persisted. A failure here must never fail the
    // application or surface provider details to the applicant.
    try {
      await createAdminNotifications({
        type: AdminNotificationType.APPLICATION_SUBMITTED,
        entityType: "JobApplication",
        entityId: created.id,
        toAdminIds: await activeAdminIdsWithPermission("CAREER_EDIT"),
        payload: {
          type: AdminNotificationType.APPLICATION_SUBMITTED,
          applicationId: created.id,
          jobTitle: truncateLabel(job.title, 100),
          applicantName: truncateLabel(draft.fullName, 80),
        },
        eventKey: `application:${created.id}`,
      });
    } catch (error) {
      console.error("[applications] notification pass failed", error);
    }

    try {
      await sendApplicationNotifications(
        {
          applicationId: created.id,
          jobTitle: job.title,
          applicantName: draft.fullName,
          applicantEmail: draft.email,
          submittedAt: new Date(),
        },
        await getLocale(),
      );
    } catch (error) {
      console.error("[applications] notification email pass failed unexpectedly", error);
    }

    return { ok: true };
  } catch {
    // Compensating cleanup: a CV object + Media row were stored before the
    // application row. Never leave orphans behind.
    if (ingested) {
      await rollbackCvIngest(ingested);
    }
    return { error: t("application.failed") };
  }
}

/** Compensating rollback for a CV stored ahead of the application row. */
async function rollbackCvIngest(ingested: { mediaId: string; objectKey: string }): Promise<void> {
  try {
    await db.media.delete({ where: { id: ingested.mediaId } });
  } catch (error) {
    console.error("[applications] failed to remove CV media row during rollback", error);
  }
  try {
    await deleteObject(ingested.objectKey);
  } catch (error) {
    console.error("[applications] failed to remove orphaned CV object during rollback", error);
  }
}

/** Update an application's status (admin only). */
export async function updateApplicationStatus(
  applicationId: string,
  newStatus: ApplicationStatus,
): Promise<{ ok?: boolean; error?: string }> {
  const admin = await assertPermission("CAREER_EDIT");
  if (!admin) return { error: "You are not authorised to update applications." };

  const existing = await db.jobApplication.findUnique({
    where: { id: applicationId },
    select: { id: true, status: true, jobId: true },
  });
  if (!existing) return { error: "This application no longer exists." };

  const ctx = await requestContext();

  try {
    await db.jobApplication.update({
      where: { id: applicationId },
      data: { status: newStatus },
    });

    await logAudit({
      actorId: admin.admin.id,
      action: "APPLICATION_STATUS_CHANGED",
      entityType: "JobApplication",
      entityId: applicationId,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: {
        jobId: existing.jobId,
        from: existing.status,
        to: newStatus,
      },
    });

    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This application no longer exists." };
    }
    return { error: "The application status could not be updated." };
  }
}
