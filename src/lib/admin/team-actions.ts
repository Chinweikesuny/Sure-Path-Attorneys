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
import type { TeamFormState, TeamMemberDraft } from "@/lib/admin/team-form";
import {
  isMediaIntentMode,
  resolveMediaIntent,
  type MediaResolution,
} from "@/lib/admin/media-resolution";

/**
 * Team CMS mutations.
 *
 * Every action re-validates the administrator and permission on the server,
 * parses + validates the submitted FormData, persists the row and its practice
 * area relationships in a single transaction, and writes audit events.
 * Nothing is trusted from the client — the <form> is a progressive-enhancement
 * shell around these Server Actions.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LIST_LIMIT = 200;
const BIO_LIMIT = 50_000;
const MAX_PRACTICE_AREAS = 50;

function nonEmpty(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

function nullable(formData: FormData, key: string): string | null {
  const value = nonEmpty(formData, key);
  return value || null;
}

function lines(formData: FormData, key: string): string[] {
  // ReversibleList renders multiple inputs that share a `name`, and empty
  // templates are submitted alongside real values; filter them out here.
  return (formData.getAll(key) ?? [])
    .map((v) => v.toString().trim())
    .filter(Boolean)
    .slice(0, LIST_LIMIT);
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

/** Parse + normalise the submitted FormData into a TeamMemberDraft. */
function parseDraft(formData: FormData): TeamMemberDraft {
  const rawStatus = formData.get("status")?.toString() ?? "DRAFT";
  const status: PublishStatus = [
    PublishStatus.DRAFT,
    PublishStatus.PUBLISHED,
    PublishStatus.ARCHIVED,
  ].includes(rawStatus as PublishStatus)
    ? (rawStatus as PublishStatus)
    : PublishStatus.DRAFT;

  const rawMode = formData.get("photoImageMode")?.toString() ?? "preserve";
  const photoImageMode: TeamMemberDraft["photoImageMode"] = isMediaIntentMode(rawMode)
    ? rawMode
    : "preserve";

  return {
    id: nullable(formData, "id") ?? undefined,
    name: nonEmpty(formData, "name"),
    slug: nonEmpty(formData, "slug"),
    title: nonEmpty(formData, "title"),
    position: nonEmpty(formData, "position"),
    shortBio: nonEmpty(formData, "shortBio"),
    bio: nonEmpty(formData, "bio"),
    education: lines(formData, "education"),
    qualifications: lines(formData, "qualifications"),
    memberships: lines(formData, "memberships"),
    publications: lines(formData, "publications"),
    barAdmissions: lines(formData, "barAdmissions"),
    languages: lines(formData, "languages"),
    email: nullable(formData, "email"),
    photoUrl: nullable(formData, "photoUrl"),
    photoMediaId: nullable(formData, "photoMediaId"),
    photoImageMode,
    photoAlt: nullable(formData, "photoAlt"),
    featured: formData.get("featured") === "on",
    order: Number.parseInt(formData.get("order")?.toString() ?? "0", 10) || 0,
    status,
    seoTitle: nullable(formData, "seoTitle"),
    seoDescription: nullable(formData, "seoDescription"),
    practiceAreaIds: [
      ...new Set(formData.getAll("practiceAreaIds").map((id) => id.toString().trim()).filter(Boolean)),
    ].slice(0, MAX_PRACTICE_AREAS),
  };
}

/**
 * Resolve the profile-photo intent against the DB and fold the outcome into
 * the payload. On failure, returns the field error for the picker.
 */
async function resolvePhotoForSave(
  draft: TeamMemberDraft,
  existingMediaId: string | null,
): Promise<
  { ok: true; photoUrl: string | null; photoMediaId: string | null } | { ok: false; state: TeamFormState }
> {
  const resolution: MediaResolution = await resolveMediaIntent(
    "team-photo",
    { mode: draft.photoImageMode, mediaId: draft.photoMediaId, legacyUrl: draft.photoUrl },
    existingMediaId,
  );
  if (!resolution.ok) {
    return {
      ok: false,
      state: {
        error: "Please correct the highlighted fields.",
        fieldErrors: { photoMediaId: resolution.error },
      },
    };
  }
  return { ok: true, photoUrl: resolution.url, photoMediaId: resolution.mediaId };
}

/** Lightweight field validation; DB-backed checks (uniqueness, FKs) follow. */
function validateDraft(draft: TeamMemberDraft): TeamFormState | null {
  const fieldErrors: NonNullable<TeamFormState["fieldErrors"]> = {};

  if (!draft.name) fieldErrors.name = "Full name is required.";
  else if (draft.name.length > 200) fieldErrors.name = "Name must be 200 characters or fewer.";

  if (!draft.slug) {
    fieldErrors.slug = "A slug is required — leave blank to generate it from the name.";
  } else if (!isValidSlug(draft.slug)) {
    fieldErrors.slug = "Slug can only contain lowercase letters, numbers and hyphens.";
  }

  if (!draft.title) fieldErrors.title = "Position/title is required.";
  else if (draft.title.length > 200) fieldErrors.title = "Position must be 200 characters or fewer.";

  if (!draft.position) fieldErrors.position = "Role/level is required.";
  else if (draft.position.length > 200) fieldErrors.position = "Role must be 200 characters or fewer.";

  if (draft.shortBio.length > 500) fieldErrors.shortBio = "Keep the short biography under 500 characters.";
  if (draft.bio.length > BIO_LIMIT) fieldErrors.bio = `Biography must be ${BIO_LIMIT.toLocaleString()} characters or fewer.`;

  if (draft.email && !EMAIL_PATTERN.test(draft.email)) {
    fieldErrors.email = "Enter a valid email address, or leave it blank.";
  } else if (draft.email && draft.email.length > 254) {
    fieldErrors.email = "Email address is too long.";
  }

  if (!Number.isFinite(draft.order) || draft.order < 0 || draft.order > 10_000) {
    fieldErrors.order = "Display order must be a number between 0 and 10,000.";
  }

  if (draft.practiceAreaIds.length > MAX_PRACTICE_AREAS) {
    fieldErrors.practiceAreas = "Too many practice areas selected.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { error: "Please correct the highlighted fields.", fieldErrors };
  }
  return null;
}

/** Verify every selected practice area id refers to an existing record. */
async function missingPracticeAreaIds(ids: string[]): Promise<string[]> {
  for (const id of ids) {
    const area = await db.practiceArea.findUnique({ where: { id }, select: { id: true } });
    if (!area) return [id];
  }
  return [];
}

function isUniqueTarget(error: unknown, target: "slug" | "email"): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code !== "P2002") return false;
  const fields = (error.meta?.target as string[] | string | undefined) ?? [];
  return (Array.isArray(fields) ? fields : [fields]).includes(target);
}

function isMissingRecord(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025"
  );
}

function isReferencedRecord(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003"
  );
}

/** Resolve the permission an action needs based on the target publish status. */
function statusPermission(
  role: AdminRole,
  status: PublishStatus,
): { allowed: boolean; reason?: string } {
  if (status === PublishStatus.PUBLISHED) {
    return hasPermission(role, "TEAM_PUBLISH")
      ? { allowed: true }
      : { allowed: false, reason: "Publishing requires the TEAM_PUBLISH permission." };
  }
  if (status === PublishStatus.ARCHIVED) {
    return hasPermission(role, "TEAM_DELETE")
      ? { allowed: true }
      : { allowed: false, reason: "Archiving requires the TEAM_DELETE permission." };
  }
  return { allowed: true };
}

function draftToData(
  draft: TeamMemberDraft,
  photo: { photoUrl: string | null; photoMediaId: string | null },
) {
  return {
    name: draft.name,
    slug: draft.slug,
    title: draft.title,
    position: draft.position,
    shortBio: draft.shortBio,
    bio: draft.bio,
    education: draft.education,
    qualifications: draft.qualifications,
    memberships: draft.memberships,
    publications: draft.publications,
    barAdmissions: draft.barAdmissions,
    languages: draft.languages,
    email: draft.email,
    photoUrl: photo.photoUrl,
    photoMediaId: photo.photoMediaId,
    photoAlt: draft.photoAlt,
    featured: draft.featured,
    order: draft.order,
    status: draft.status,
    seoTitle: draft.seoTitle,
    seoDescription: draft.seoDescription,
  };
}

/** Create a team member (TEAM_CREATE; publish/archive need extra grants). */
export async function createTeamMember(
  _prev: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  const admin = await currentAdminFor("TEAM_CREATE");
  if (!admin) return { error: "You are not authorised to create team members." };

  const draft = parseDraft(formData);
  if (!draft.slug) {
    draft.slug = slugify(draft.name) || SLUG_FALLBACK;
  }

  const validation = validateDraft(draft);
  if (validation) return validation;

  const statusGate = statusPermission(admin.role, draft.status);
  if (!statusGate.allowed) return { error: statusGate.reason };

  const missing = await missingPracticeAreaIds(draft.practiceAreaIds);
  if (missing.length > 0) {
    return { fieldErrors: { practiceAreas: "One or more practice areas no longer exist." } };
  }

  const photo = await resolvePhotoForSave(draft, null);
  if (!photo.ok) return photo.state;

  const { ipAddress, userAgent } = await requestContext();

  let createdId: string;
  try {
    const created = await db.$transaction(async (tx) => {
      return tx.teamMember.create({
        data: {
          ...draftToData(draft, photo),
          practiceAreas: {
            connect: draft.practiceAreaIds.map((id) => ({ id })),
          },
        },
        select: { id: true },
      });
    });
    createdId = created.id;

    await logAudit({
      actorId: admin.adminId,
      action: "TEAM_MEMBER_CREATED",
      entityType: "TeamMember",
      entityId: created.id,
      ipAddress,
      userAgent,
      metadata: { name: draft.name, slug: draft.slug, status: draft.status },
    });
    if (draft.status === PublishStatus.PUBLISHED) {
      await logAudit({
        actorId: admin.adminId,
        action: "TEAM_MEMBER_PUBLISHED",
        entityType: "TeamMember",
        entityId: created.id,
        ipAddress,
        userAgent,
        metadata: { name: draft.name, slug: draft.slug },
      });
    }
  } catch (error) {
    if (isUniqueTarget(error, "slug")) {
      return { fieldErrors: { slug: "This slug is already in use by another profile." } };
    }
    if (isUniqueTarget(error, "email")) {
      return { fieldErrors: { email: "Another profile already uses this email address." } };
    }
    return { error: "The team member could not be saved. Please try again." };
  }

  // redirect() throws (NEXT_REDIRECT); it must live OUTSIDE the try/catch so the
  // redirect is not swallowed and reported as a save failure. The record above
  // has already been committed, so a successful client navigation is expected.
  scheduleIndexNowNotification([`/our-people/${draft.slug}`, "/our-people"]);
  redirect(`/admin/team/${createdId}?created=1`);
}

/** Update an existing team member (TEAM_EDIT; publish/archive need extra grants). */
export async function updateTeamMember(
  _prev: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  const admin = await currentAdminFor("TEAM_EDIT");
  if (!admin) return { error: "You are not authorised to edit team members." };

  const draft = parseDraft(formData);
  const id = draft.id;
  if (!id) return { error: "Missing team member id." };

  if (!draft.slug) {
    draft.slug = slugify(formData.get("name")?.toString() ?? "") || SLUG_FALLBACK;
  }

  const validation = validateDraft(draft);
  if (validation) return validation;

  const statusGate = statusPermission(admin.role, draft.status);
  if (!statusGate.allowed) return { error: statusGate.reason };

  const [existing, missing] = await Promise.all([
    db.teamMember.findUnique({
      where: { id },
      select: { id: true, status: true, name: true, slug: true, photoMediaId: true },
    }),
    missingPracticeAreaIds(draft.practiceAreaIds),
  ]);
  if (!existing) return { error: "This team member no longer exists." };
  if (missing.length > 0) {
    return { fieldErrors: { practiceAreas: "One or more practice areas no longer exist." } };
  }

  const photo = await resolvePhotoForSave(draft, existing.photoMediaId);
  if (!photo.ok) return photo.state;

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction(async (tx) => {
      await tx.teamMember.update({
        where: { id },
        data: {
          ...draftToData(draft, photo),
          practiceAreas: { set: draft.practiceAreaIds.map((areaId) => ({ id: areaId })) },
        },
        select: { id: true },
      });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "TEAM_MEMBER_UPDATED",
      entityType: "TeamMember",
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
          action: "TEAM_MEMBER_PUBLISHED",
          entityType: "TeamMember",
          entityId: id,
          ipAddress,
          userAgent,
          metadata: { name: draft.name, slug: draft.slug },
        });
      } else if (from === PublishStatus.PUBLISHED && to === PublishStatus.DRAFT) {
        await logAudit({
          actorId: admin.adminId,
          action: "TEAM_MEMBER_UNPUBLISHED",
          entityType: "TeamMember",
          entityId: id,
          ipAddress,
          userAgent,
          metadata: { name: draft.name, slug: draft.slug },
        });
      } else if (to === PublishStatus.ARCHIVED) {
        await logAudit({
          actorId: admin.adminId,
          action: "TEAM_MEMBER_ARCHIVED",
          entityType: "TeamMember",
          entityId: id,
          ipAddress,
          userAgent,
          metadata: { name: draft.name, slug: draft.slug },
        });
      }
    }

    scheduleIndexNowNotification([`/our-people/${draft.slug}`, `/our-people/${existing.slug}`, "/our-people"]);
    return { ok: true };
  } catch (error) {
    if (isUniqueTarget(error, "slug")) {
      return { fieldErrors: { slug: "This slug is already in use by another profile." } };
    }
    if (isUniqueTarget(error, "email")) {
      return { fieldErrors: { email: "Another profile already uses this email address." } };
    }
    if (isMissingRecord(error)) {
      return { error: "This team member no longer exists." };
    }
    return { error: "The team member could not be saved. Please try again." };
  }
}

/** Dispatcher used by the client editor — routes create vs. edit by `mode`. */
export async function saveTeamMember(
  _prev: TeamFormState,
  formData: FormData,
): Promise<TeamFormState> {
  const mode = formData.get("mode")?.toString();
  if (mode === "create") return createTeamMember(_prev, formData);
  if (mode === "edit") return updateTeamMember(_prev, formData);
  return { error: "Unknown form mode." };
}

/** Delete a team member (TEAM_DELETE). Archive is preferred where possible. */
export async function deleteTeamMember(formData: FormData): Promise<TeamFormState> {
  const admin = await currentAdminFor("TEAM_DELETE");
  if (!admin) return { error: "You are not authorised to delete team members." };

  const id = nonEmpty(formData, "id");
  if (!id) return { error: "Missing team member id." };

  // Load the name for the audit record before the row is gone.
  const existing = await db.teamMember.findUnique({
    where: { id },
    select: { id: true, name: true, slug: true },
  });
  if (!existing) return { error: "This team member no longer exists." };

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction(async (tx) => {
      await tx.teamMember.delete({ where: { id } });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "TEAM_MEMBER_DELETED",
      entityType: "TeamMember",
      entityId: id,
      ipAddress,
      userAgent,
      metadata: { name: existing.name, slug: existing.slug },
    });

    scheduleIndexNowNotification([`/our-people/${existing.slug}`, "/our-people"]);
    return { ok: true };
  } catch (error) {
    if (isReferencedRecord(error)) {
      return {
        error:
          "This member is linked to existing insights and cannot be deleted. Archive the profile instead.",
      };
    }
    if (isMissingRecord(error)) {
      return { error: "This team member no longer exists." };
    }
    return { error: "The team member could not be deleted." };
  }
}