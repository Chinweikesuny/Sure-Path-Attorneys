"use server";

import { headers } from "next/headers";
import { ApplicationStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { ingestApplicationCv } from "@/lib/storage/cv";
import { deleteObject } from "@/lib/storage";
import type { ApplicationFormState, ApplicationDraft } from "@/lib/admin/application-form";

/** Public CV ingestion guard: at most 5 CV uploads per 15 minutes per client. */
const CV_SUBMISSION_LIMIT = 5;
const CV_SUBMISSION_WINDOW_MS = 15 * 60 * 1000;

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

function validateApplicationDraft(draft: ApplicationDraft): ApplicationFormState | null {
  const fieldErrors: NonNullable<ApplicationFormState["fieldErrors"]> = {};

  if (!draft.jobId) fieldErrors.jobId = "A job must be selected.";
  if (!draft.fullName) fieldErrors.fullName = "Full name is required.";
  if (!draft.email) fieldErrors.email = "Email is required.";
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email))
    fieldErrors.email = "Please enter a valid email address.";

  if (Object.keys(fieldErrors).length > 0) {
    return { error: "Please correct the highlighted fields.", fieldErrors };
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
  const validation = validateApplicationDraft(draft);
  if (validation) return validation;

  // Verify the job exists and is published
  const job = await db.job.findUnique({
    where: { id: draft.jobId },
    select: { id: true, status: true, title: true },
  });
  if (!job) return { fieldErrors: { jobId: "This position no longer exists." } };
  if (job.status !== "PUBLISHED") {
    return { fieldErrors: { jobId: "This position is no longer accepting applications." } };
  }

  let cvMediaId: string | null = null;
  let ingested: { mediaId: string; objectKey: string } | null = null;
  if (draft.cv) {
    const requestHeaders = await headers();
    const ip = clientIp(requestHeaders);
    const rateLimit = consumeRateLimit(`cv-submit:${ip}`, {
      limit: CV_SUBMISSION_LIMIT,
      windowMs: CV_SUBMISSION_WINDOW_MS,
    });
    if (!rateLimit.ok) {
      return {
        fieldErrors: {
          cv: `Too many CV submissions. Please try again in ${Math.ceil(
            rateLimit.retryAfterSeconds / 60,
          )} minute${rateLimit.retryAfterSeconds > 60 ? "s" : ""}.`,
        },
      };
    }

    const result = await ingestApplicationCv(draft.cv);
    if (!result.ok) {
      return { fieldErrors: { cv: result.error } };
    }
    ingested = { mediaId: result.mediaId, objectKey: result.objectKey };
    cvMediaId = ingested.mediaId;
  }

  try {
    await db.jobApplication.create({
      data: {
        jobId: draft.jobId,
        fullName: draft.fullName,
        email: draft.email,
        phone: draft.phone,
        coverLetter: draft.coverLetter,
        cvMediaId,
        status: "SUBMITTED",
      },
    });

    return { ok: true };
  } catch {
    // Compensating cleanup: a CV object + Media row were stored before the
    // application row. Never leave orphans behind.
    if (ingested) {
      await rollbackCvIngest(ingested);
    }
    return { error: "Your application could not be submitted. Please try again." };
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
