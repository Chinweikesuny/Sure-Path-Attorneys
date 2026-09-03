"use server";

import { headers } from "next/headers";
import { ApplicationStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import type { ApplicationFormState, ApplicationDraft } from "@/lib/admin/application-form";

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
  return {
    jobId: nonEmpty(formData, "jobId"),
    fullName: nonEmpty(formData, "fullName"),
    email: nonEmpty(formData, "email"),
    phone: nullable(formData, "phone"),
    coverLetter: nullable(formData, "coverLetter"),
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

  try {
    await db.jobApplication.create({
      data: {
        jobId: draft.jobId,
        fullName: draft.fullName,
        email: draft.email,
        phone: draft.phone,
        coverLetter: draft.coverLetter,
        status: "SUBMITTED",
      },
    });

    return { ok: true };
  } catch {
    return { error: "Your application could not be submitted. Please try again." };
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
