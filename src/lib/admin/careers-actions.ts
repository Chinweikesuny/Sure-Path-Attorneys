"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { JobStatus, Prisma, type AdminRole } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { hasPermission, type Permission } from "@/lib/auth/rbac";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { slugify, SLUG_FALLBACK, isValidSlug } from "@/lib/slugify";
import { scheduleIndexNowNotification } from "@/lib/seo/indexnow-notify";
import type { JobFormState, JobDraft } from "@/lib/admin/job-form";

/**
 * Careers CMS mutations.
 *
 * Every action re-validates the administrator and permission on the server,
 * parses + validates the submitted FormData, persists the row in a single
 * transaction, and writes audit events. Nothing is trusted from the client —
 * the <form> is a progressive-enhancement shell around these Server Actions.
 */

const SUMMARY_LIMIT = 1000;
const DESCRIPTION_LIMIT = 80_000;
const MAX_REQUIREMENTS = 50;

function nonEmpty(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

function nullable(formData: FormData, key: string): string | null {
  const value = nonEmpty(formData, key);
  return value || null;
}

function parseDraft(formData: FormData): JobDraft {
  const rawStatus = formData.get("status")?.toString() ?? "DRAFT";
  const status: JobStatus = [
    JobStatus.DRAFT,
    JobStatus.PUBLISHED,
    JobStatus.CLOSED,
    JobStatus.ARCHIVED,
  ].includes(rawStatus as JobStatus)
    ? (rawStatus as JobStatus)
    : JobStatus.DRAFT;

  const rawType = formData.get("type")?.toString() ?? "FULL_TIME";

  const requirements = formData
    .getAll("requirements")
    .map((v) => v.toString().trim())
    .filter(Boolean);

  return {
    id: nullable(formData, "id") ?? undefined,
    title: nonEmpty(formData, "title"),
    slug: nonEmpty(formData, "slug"),
    department: nonEmpty(formData, "department"),
    location: nonEmpty(formData, "location"),
    type: rawType as JobDraft["type"],
    summary: nonEmpty(formData, "summary"),
    description: formData.get("description")?.toString() ?? "",
    requirements,
    status,
    publishedAt: null,
    seoTitle: nullable(formData, "seoTitle"),
    seoDescription: nullable(formData, "seoDescription"),
  };
}

function validateDraft(draft: JobDraft): JobFormState | null {
  const fieldErrors: NonNullable<JobFormState["fieldErrors"]> = {};

  if (!draft.title) fieldErrors.title = "A title is required.";
  else if (draft.title.length > 400) fieldErrors.title = "Title must be 400 characters or fewer.";

  if (!draft.slug) {
    fieldErrors.slug = "A slug is required — leave blank to generate it from the title.";
  } else if (!isValidSlug(draft.slug)) {
    fieldErrors.slug = "Slug can only contain lowercase letters, numbers and hyphens.";
  }

  if (!draft.department) fieldErrors.department = "Department is required.";
  if (!draft.location) fieldErrors.location = "Location is required.";

  if (!draft.summary) fieldErrors.summary = "A summary is required.";
  else if (draft.summary.length > SUMMARY_LIMIT)
    fieldErrors.summary = `Summary must be ${SUMMARY_LIMIT} characters or fewer.`;

  if (!draft.description.trim()) fieldErrors.description = "A job description is required.";
  else if (draft.description.length > DESCRIPTION_LIMIT)
    fieldErrors.description = `Description must be ${DESCRIPTION_LIMIT.toLocaleString()} characters or fewer.`;

  if (draft.requirements.length > MAX_REQUIREMENTS)
    fieldErrors.requirements = `Maximum ${MAX_REQUIREMENTS} requirements allowed.`;

  if (Object.keys(fieldErrors).length > 0) {
    return { error: "Please correct the highlighted fields.", fieldErrors };
  }
  return null;
}

function isUniqueTarget(error: unknown, target: "slug"): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code !== "P2002") return false;
  const fields = (error.meta?.target as string[] | string | undefined) ?? [];
  return (Array.isArray(fields) ? fields : [fields]).includes(target);
}

function isMissingRecord(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
}

function statusPermission(
  role: AdminRole,
  status: JobStatus,
): { allowed: boolean; reason?: string } {
  if (status === JobStatus.PUBLISHED) {
    return hasPermission(role, "CAREER_PUBLISH")
      ? { allowed: true }
      : { allowed: false, reason: "Publishing requires the CAREER_PUBLISH permission." };
  }
  if (status === JobStatus.ARCHIVED || status === JobStatus.CLOSED) {
    return hasPermission(role, "CAREER_DELETE")
      ? { allowed: true }
      : { allowed: false, reason: "Closing/archiving requires the CAREER_DELETE permission." };
  }
  return { allowed: true };
}

async function currentAdminFor(permission: Permission): Promise<
  { adminId: string; role: AdminRole } | null
> {
  const current = await assertPermission(permission);
  return current ? { adminId: current.admin.id, role: current.admin.role } : null;
}

async function requestContext() {
  const requestHeaders = await headers();
  return describeRequest(requestHeaders);
}

async function logCtx(admin: { adminId: string }) {
  const { ipAddress, userAgent } = await requestContext();
  return { actorId: admin.adminId, ipAddress, userAgent };
}

/** Create a job (CAREER_CREATE; publish/close/archive need extra grants). */
export async function createJob(
  _prev: JobFormState,
  formData: FormData,
): Promise<JobFormState> {
  const admin = await currentAdminFor("CAREER_CREATE");
  if (!admin) return { error: "You are not authorised to create jobs." };

  const draft = parseDraft(formData);
  if (!draft.slug) draft.slug = slugify(draft.title) || SLUG_FALLBACK;

  const validation = validateDraft(draft);
  if (validation) return validation;

  const statusGate = statusPermission(admin.role, draft.status);
  if (!statusGate.allowed) return { error: statusGate.reason };

  const ctx = await logCtx(admin);

  let createdId: string;
  try {
    const created = await db.$transaction(async (tx) => {
      const row = await tx.job.create({
        data: {
          title: draft.title,
          slug: draft.slug,
          department: draft.department,
          location: draft.location,
          type: draft.type,
          summary: draft.summary,
          description: draft.description,
          requirements: draft.requirements,
          status: draft.status,
          publishedAt: draft.status === JobStatus.PUBLISHED ? new Date() : null,
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
        },
        select: { id: true },
      });
      return row;
    });
    createdId = created.id;

    await logAudit({
      actorId: admin.adminId,
      action: "JOB_CREATED",
      entityType: "Job",
      entityId: created.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { title: draft.title, slug: draft.slug, status: draft.status },
    });
    if (draft.status === JobStatus.PUBLISHED) {
      await logAudit({
        actorId: admin.adminId,
        action: "JOB_PUBLISHED",
        entityType: "Job",
        entityId: created.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        metadata: { title: draft.title, slug: draft.slug },
      });
    }
  } catch (error) {
    if (isUniqueTarget(error, "slug")) {
      return { fieldErrors: { slug: "This slug is already in use by another job." } };
    }
    return { error: "The job could not be saved. Please try again." };
  }

  scheduleIndexNowNotification([`/careers/${draft.slug}`, "/careers", "/"]);
  redirect(`/admin/careers/${createdId}?created=1`);
}

/** Update an existing job (CAREER_EDIT; publish/close/archive need extra grants). */
export async function updateJob(
  _prev: JobFormState,
  formData: FormData,
): Promise<JobFormState> {
  const admin = await currentAdminFor("CAREER_EDIT");
  if (!admin) return { error: "You are not authorised to edit jobs." };

  const draft = parseDraft(formData);
  const id = draft.id;
  if (!id) return { error: "Missing job id." };

  if (!draft.slug) draft.slug = slugify(formData.get("title")?.toString() ?? "") || SLUG_FALLBACK;

  const validation = validateDraft(draft);
  if (validation) return validation;

  const statusGate = statusPermission(admin.role, draft.status);
  if (!statusGate.allowed) return { error: statusGate.reason };

  const existing = await db.job.findUnique({
    where: { id },
    select: { id: true, status: true, title: true, slug: true, publishedAt: true },
  });
  if (!existing) return { error: "This job no longer exists." };

  const ctx = await logCtx(admin);

  try {
    await db.$transaction(async (tx) => {
      const to = draft.status;
      let publishedAt = existing.publishedAt;
      if (to === JobStatus.PUBLISHED && existing.status !== JobStatus.PUBLISHED) {
        publishedAt = new Date();
      } else if (to !== JobStatus.PUBLISHED && existing.status === JobStatus.PUBLISHED) {
        publishedAt = null;
      }
      await tx.job.update({
        where: { id },
        data: {
          title: draft.title,
          slug: draft.slug,
          department: draft.department,
          location: draft.location,
          type: draft.type,
          summary: draft.summary,
          description: draft.description,
          requirements: draft.requirements,
          status: draft.status,
          publishedAt,
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
        },
        select: { id: true },
      });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "JOB_UPDATED",
      entityType: "Job",
      entityId: id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { title: draft.title, slug: draft.slug, status: draft.status },
    });

    const from = existing.status;
    const to = draft.status;
    if (from !== to) {
      if (to === JobStatus.PUBLISHED) {
        await logAudit({
          actorId: admin.adminId,
          action: "JOB_PUBLISHED",
          entityType: "Job",
          entityId: id,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          metadata: { title: draft.title, slug: draft.slug },
        });
      } else if (to === JobStatus.CLOSED) {
        await logAudit({
          actorId: admin.adminId,
          action: "JOB_CLOSED",
          entityType: "Job",
          entityId: id,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          metadata: { title: draft.title, slug: draft.slug },
        });
      } else if (to === JobStatus.ARCHIVED) {
        await logAudit({
          actorId: admin.adminId,
          action: "JOB_ARCHIVED",
          entityType: "Job",
          entityId: id,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          metadata: { title: draft.title, slug: draft.slug },
        });
      }
    }

    scheduleIndexNowNotification([`/careers/${draft.slug}`, `/careers/${existing.slug}`, "/careers", "/"]);
    return { ok: true };
  } catch (error) {
    if (isUniqueTarget(error, "slug")) {
      return { fieldErrors: { slug: "This slug is already in use by another job." } };
    }
    if (isMissingRecord(error)) {
      return { error: "This job no longer exists." };
    }
    return { error: "The job could not be saved. Please try again." };
  }
}

/** Dispatcher used by the client editor — routes create vs. edit by `mode`. */
export async function saveJob(
  _prev: JobFormState,
  formData: FormData,
): Promise<JobFormState> {
  const mode = formData.get("mode")?.toString();
  if (mode === "create") return createJob(_prev, formData);
  if (mode === "edit") return updateJob(_prev, formData);
  return { error: "Unknown form mode." };
}

/** Hard-delete a job (CAREER_DELETE). Archiving is preferred for published content. */
export async function deleteJob(formData: FormData): Promise<JobFormState> {
  const admin = await currentAdminFor("CAREER_DELETE");
  if (!admin) return { error: "You are not authorised to delete jobs." };

  const id = nonEmpty(formData, "id");
  if (!id) return { error: "Missing job id." };

  const existing = await db.job.findUnique({
    where: { id },
    select: { id: true, title: true, slug: true },
  });
  if (!existing) return { error: "This job no longer exists." };

  const ctx = await logCtx(admin);

  try {
    await db.$transaction(async (tx) => {
      await tx.job.delete({ where: { id } });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "JOB_DELETED",
      entityType: "Job",
      entityId: id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { title: existing.title, slug: existing.slug },
    });

    scheduleIndexNowNotification([`/careers/${existing.slug}`, "/careers", "/"]);
    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This job no longer exists." };
    }
    return { error: "The job could not be deleted." };
  }
}
