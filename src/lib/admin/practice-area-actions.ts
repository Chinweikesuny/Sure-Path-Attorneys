"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { PublishStatus, Prisma, type AdminRole } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { hasPermission, type Permission } from "@/lib/auth/rbac";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { slugify, SLUG_FALLBACK, isValidSlug } from "@/lib/slugify";
import { scheduleIndexNowNotification } from "@/lib/seo/indexnow-notify";
import type { PracticeAreaDraft, PracticeAreaFormState } from "@/lib/admin/practice-area-form";

/**
 * Practice Areas CMS mutations.
 *
 * Every action re-validates the administrator and permission on the server,
 * parses + validates the submitted FormData, persists the row in a single
 * transaction, and writes audit events. Nothing is trusted from the client —
 * the <form> is a progressive-enhancement shell around these Server Actions.
 *
 * Delete protection: an area referenced by one or more TeamMember profiles can
 * never be hard-deleted — the request is refused server-side. Archive is the
 * safe way to withdraw a published area from the public site.
 */

const SUMMARY_LIMIT = 1000;
const DESCRIPTION_LIMIT = 50_000;
const APPROACH_LIMIT = 20_000;
const MAX_SERVICES = 50;
const SERVICE_LIMIT = 300;

function nonEmpty(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

function nullable(formData: FormData, key: string): string | null {
  const value = nonEmpty(formData, key);
  return value || null;
}

function services(formData: FormData): string[] {
  // ReversibleList renders multiple inputs that share a `name`, and empty
  // templates are submitted alongside real values; filter them out here.
  return (formData.getAll("services") ?? [])
    .map((v) => v.toString().trim())
    .filter(Boolean)
    .slice(0, MAX_SERVICES);
}

function parseDraft(formData: FormData): PracticeAreaDraft {
  const rawStatus = formData.get("status")?.toString() ?? "DRAFT";
  const status: PublishStatus = [
    PublishStatus.DRAFT,
    PublishStatus.PUBLISHED,
    PublishStatus.ARCHIVED,
  ].includes(rawStatus as PublishStatus)
    ? (rawStatus as PublishStatus)
    : PublishStatus.DRAFT;

  return {
    id: nullable(formData, "id") ?? undefined,
    name: nonEmpty(formData, "name"),
    slug: nonEmpty(formData, "slug"),
    summary: nonEmpty(formData, "summary"),
    description: formData.get("description")?.toString() ?? "",
    services: services(formData),
    approach: formData.get("approach")?.toString() ?? "",
    order: Number.parseInt(formData.get("order")?.toString() ?? "0", 10) || 0,
    provisional: formData.get("provisional") === "on",
    status,
    seoTitle: nullable(formData, "seoTitle"),
    seoDescription: nullable(formData, "seoDescription"),
  };
}

function validateDraft(draft: PracticeAreaDraft): PracticeAreaFormState | null {
  const fieldErrors: NonNullable<PracticeAreaFormState["fieldErrors"]> = {};

  if (!draft.name) fieldErrors.name = "A name is required.";
  else if (draft.name.length > 200) fieldErrors.name = "Name must be 200 characters or fewer.";

  if (!draft.slug) {
    fieldErrors.slug = "A slug is required — leave blank to generate it from the name.";
  } else if (!isValidSlug(draft.slug)) {
    fieldErrors.slug = "Slug can only contain lowercase letters, numbers and hyphens.";
  }

  if (!draft.summary) fieldErrors.summary = "A summary is required.";
  else if (draft.summary.length > SUMMARY_LIMIT)
    fieldErrors.summary = `Summary must be ${SUMMARY_LIMIT} characters or fewer.`;

  if (!draft.description.trim()) fieldErrors.description = "A description is required.";
  else if (draft.description.length > DESCRIPTION_LIMIT)
    fieldErrors.description = `Description must be ${DESCRIPTION_LIMIT.toLocaleString()} characters or fewer.`;

  if (!draft.approach.trim()) fieldErrors.approach = "An approach is required.";
  else if (draft.approach.length > APPROACH_LIMIT)
    fieldErrors.approach = `Approach must be ${APPROACH_LIMIT.toLocaleString()} characters or fewer.`;

  if (!Number.isFinite(draft.order) || draft.order < 0 || draft.order > 10_000) {
    fieldErrors.order = "Display order must be a number between 0 and 10,000.";
  }

  if (draft.services.some((service) => service.length > SERVICE_LIMIT)) {
    fieldErrors.services = `Each service must be ${SERVICE_LIMIT} characters or fewer.`;
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { error: "Please correct the highlighted fields.", fieldErrors };
  }
  return null;
}

/** Resolve the permission an action needs based on the target publish status. */
function statusPermission(
  role: AdminRole,
  status: PublishStatus,
): { allowed: boolean; reason?: string } {
  if (status === PublishStatus.PUBLISHED) {
    return hasPermission(role, "PRACTICE_PUBLISH")
      ? { allowed: true }
      : { allowed: false, reason: "Publishing requires the PRACTICE_PUBLISH permission." };
  }
  if (status === PublishStatus.ARCHIVED) {
    return hasPermission(role, "PRACTICE_DELETE")
      ? { allowed: true }
      : { allowed: false, reason: "Archiving requires the PRACTICE_DELETE permission." };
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

function isUniqueTarget(error: unknown, target: "slug"): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code !== "P2002") return false;
  const fields = (error.meta?.target as string[] | string | undefined) ?? [];
  return (Array.isArray(fields) ? fields : [fields]).includes(target);
}

function isMissingRecord(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
}

/** Create a practice area (PRACTICE_CREATE; publish/archive need extra grants). */
export async function createPracticeArea(
  _prev: PracticeAreaFormState,
  formData: FormData,
): Promise<PracticeAreaFormState> {
  const admin = await currentAdminFor("PRACTICE_CREATE");
  if (!admin) return { error: "You are not authorised to create practice areas." };

  const draft = parseDraft(formData);
  if (!draft.slug) draft.slug = slugify(draft.name) || SLUG_FALLBACK;

  const validation = validateDraft(draft);
  if (validation) return validation;

  const statusGate = statusPermission(admin.role, draft.status);
  if (!statusGate.allowed) return { error: statusGate.reason };

  const { ipAddress, userAgent } = await requestContext();

  let createdId: string;
  try {
    const created = await db.$transaction(async (tx) => {
      return tx.practiceArea.create({
        data: {
          name: draft.name,
          slug: draft.slug,
          summary: draft.summary,
          description: draft.description,
          services: draft.services,
          approach: draft.approach,
          order: draft.order,
          provisional: draft.provisional,
          status: draft.status,
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
        },
        select: { id: true },
      });
    });
    createdId = created.id;

    await logAudit({
      actorId: admin.adminId,
      action: "PRACTICE_AREA_CREATED",
      entityType: "PracticeArea",
      entityId: created.id,
      ipAddress,
      userAgent,
      metadata: { name: draft.name, slug: draft.slug, status: draft.status },
    });
    if (draft.status === PublishStatus.PUBLISHED) {
      await logAudit({
        actorId: admin.adminId,
        action: "PRACTICE_AREA_PUBLISHED",
        entityType: "PracticeArea",
        entityId: created.id,
        ipAddress,
        userAgent,
        metadata: { name: draft.name, slug: draft.slug },
      });
    }
  } catch (error) {
    if (isUniqueTarget(error, "slug")) {
      return { fieldErrors: { slug: "This slug is already in use by another practice area." } };
    }
    return { error: "The practice area could not be saved. Please try again." };
  }

  // redirect() throws (NEXT_REDIRECT); it must live OUTSIDE the try/catch so
  // the redirect is not swallowed and reported as a save failure.
  scheduleIndexNowNotification([`/practice-areas/${draft.slug}`, "/practice-areas", "/"]);
  redirect(`/admin/practice-areas/${createdId}?created=1`);
}

/** Update an existing practice area (PRACTICE_EDIT; publish/archive need extra grants). */
export async function updatePracticeArea(
  _prev: PracticeAreaFormState,
  formData: FormData,
): Promise<PracticeAreaFormState> {
  const admin = await currentAdminFor("PRACTICE_EDIT");
  if (!admin) return { error: "You are not authorised to edit practice areas." };

  const draft = parseDraft(formData);
  const id = draft.id;
  if (!id) return { error: "Missing practice area id." };

  if (!draft.slug) draft.slug = slugify(formData.get("name")?.toString() ?? "") || SLUG_FALLBACK;

  const validation = validateDraft(draft);
  if (validation) return validation;

  const statusGate = statusPermission(admin.role, draft.status);
  if (!statusGate.allowed) return { error: statusGate.reason };

  const existing = await db.practiceArea.findUnique({
    where: { id },
    select: { id: true, status: true, name: true, slug: true },
  });
  if (!existing) return { error: "This practice area no longer exists." };

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction(async (tx) => {
      await tx.practiceArea.update({
        where: { id },
        data: {
          name: draft.name,
          slug: draft.slug,
          summary: draft.summary,
          description: draft.description,
          services: draft.services,
          approach: draft.approach,
          order: draft.order,
          provisional: draft.provisional,
          status: draft.status,
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
        },
        select: { id: true },
      });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "PRACTICE_AREA_UPDATED",
      entityType: "PracticeArea",
      entityId: id,
      ipAddress,
      userAgent,
      metadata: { name: draft.name, slug: draft.slug, status: draft.status },
    });

    // Status-transition events (updates can move between workflows).
    const from = existing.status;
    const to = draft.status;
    if (from !== to) {
      if (to === PublishStatus.PUBLISHED) {
        await logAudit({
          actorId: admin.adminId,
          action: "PRACTICE_AREA_PUBLISHED",
          entityType: "PracticeArea",
          entityId: id,
          ipAddress,
          userAgent,
          metadata: { name: draft.name, slug: draft.slug },
        });
      } else if (from === PublishStatus.PUBLISHED && to === PublishStatus.DRAFT) {
        await logAudit({
          actorId: admin.adminId,
          action: "PRACTICE_AREA_UNPUBLISHED",
          entityType: "PracticeArea",
          entityId: id,
          ipAddress,
          userAgent,
          metadata: { name: draft.name, slug: draft.slug },
        });
      } else if (to === PublishStatus.ARCHIVED) {
        await logAudit({
          actorId: admin.adminId,
          action: "PRACTICE_AREA_ARCHIVED",
          entityType: "PracticeArea",
          entityId: id,
          ipAddress,
          userAgent,
          metadata: { name: draft.name, slug: draft.slug },
        });
      }
    }

    scheduleIndexNowNotification([`/practice-areas/${draft.slug}`, `/practice-areas/${existing.slug}`, "/practice-areas", "/"]);
    return { ok: true };
  } catch (error) {
    if (isUniqueTarget(error, "slug")) {
      return { fieldErrors: { slug: "This slug is already in use by another practice area." } };
    }
    if (isMissingRecord(error)) {
      return { error: "This practice area no longer exists." };
    }
    return { error: "The practice area could not be saved. Please try again." };
  }
}

/** Publish a practice area from the list (PRACTICE_PUBLISH). */
export async function publishPracticeArea(formData: FormData): Promise<PracticeAreaFormState> {
  const admin = await currentAdminFor("PRACTICE_PUBLISH");
  if (!admin) return { error: "You are not authorised to publish practice areas." };

  const id = nonEmpty(formData, "id");
  if (!id) return { error: "Missing practice area id." };

  const existing = await db.practiceArea.findUnique({
    where: { id },
    select: { id: true, status: true, name: true, slug: true },
  });
  if (!existing) return { error: "This practice area no longer exists." };
  if (existing.status === PublishStatus.PUBLISHED) return { ok: true };

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction(async (tx) => {
      await tx.practiceArea.update({
        where: { id },
        data: { status: PublishStatus.PUBLISHED },
        select: { id: true },
      });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "PRACTICE_AREA_PUBLISHED",
      entityType: "PracticeArea",
      entityId: id,
      ipAddress,
      userAgent,
      metadata: { name: existing.name, slug: existing.slug },
    });

    scheduleIndexNowNotification([`/practice-areas/${existing.slug}`, "/practice-areas", "/"]);
    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This practice area no longer exists." };
    }
    return { error: "The practice area could not be published. Please try again." };
  }
}

/** Dispatcher used by the client editor — routes create vs. edit by `mode`. */
export async function savePracticeArea(
  _prev: PracticeAreaFormState,
  formData: FormData,
): Promise<PracticeAreaFormState> {
  const mode = formData.get("mode")?.toString();
  if (mode === "create") return createPracticeArea(_prev, formData);
  if (mode === "edit") return updatePracticeArea(_prev, formData);
  return { error: "Unknown form mode." };
}

/**
 * Hard-delete a practice area (PRACTICE_DELETE). Refused when the area is
 * referenced by one or more team profiles — archive is the safe way to
 * withdraw published content.
 */
export async function deletePracticeArea(formData: FormData): Promise<PracticeAreaFormState> {
  const admin = await currentAdminFor("PRACTICE_DELETE");
  if (!admin) return { error: "You are not authorised to delete practice areas." };

  const id = nonEmpty(formData, "id");
  if (!id) return { error: "Missing practice area id." };

  // Load the name for the audit record before the row is gone.
  const existing = await db.practiceArea.findUnique({
    where: { id },
    select: { id: true, name: true, slug: true },
  });
  if (!existing) return { error: "This practice area no longer exists." };

  // Reference-aware delete guard: TeamMember profiles tag areas by id, so a
  // hard delete would strand those associations. Refuse with a clear message.
  const referencedBy = await db.teamMember.count({
    where: { practiceAreas: { some: { id } } },
  });
  if (referencedBy > 0) {
    return {
      error: `This practice area is linked to ${referencedBy} ${
        referencedBy === 1 ? "team profile" : "team profiles"
      } and cannot be deleted. Archive the area instead.`,
    };
  }

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction(async (tx) => {
      await tx.practiceArea.delete({ where: { id } });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "PRACTICE_AREA_DELETED",
      entityType: "PracticeArea",
      entityId: id,
      ipAddress,
      userAgent,
      metadata: { name: existing.name, slug: existing.slug },
    });

    scheduleIndexNowNotification([`/practice-areas/${existing.slug}`, "/practice-areas", "/"]);
    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This practice area no longer exists." };
    }
    return { error: "The practice area could not be deleted." };
  }
}