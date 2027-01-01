"use server";

import { headers } from "next/headers";
import { MediaKind, MediaVisibility, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { deleteObject, publicObjectUrl } from "@/lib/storage";
import { assertCvPinned } from "@/lib/admin/media-cv-guard";
import { mediaReferenceForUrls, mediaReferenceForIds } from "@/lib/admin/media-reference";
import type { MediaDraft, MediaFormState } from "@/lib/admin/media-form";

function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function guessMimeFromUrl(url: string): string | null {
  try {
    const ext = new URL(url).pathname.split(".").pop()?.toLowerCase() ?? "";
    const map: Record<string, string> = {
      jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp",
      gif: "image/gif", svg: "image/svg+xml", pdf: "application/pdf",
      mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", wav: "audio/wav",
    };
    return map[ext] ?? null;
  } catch {
    return null;
  }
}

/**
 * Media Library mutations.
 *
 * Every action re-validates the administrator and permission on the server,
 * parses + validates the submitted FormData, persists the row and writes audit
 * events. Deleting a media record also removes its object from storage, but
 * only after reference checks confirm nothing live still points at it.
 */

function nonEmpty(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

function nullable(formData: FormData, key: string): string | null {
  const value = nonEmpty(formData, key);
  return value || null;
}

function parseDraft(formData: FormData): MediaDraft {
  const rawKind = formData.get("kind")?.toString() ?? "IMAGE";
  const kind: MediaKind = Object.values(MediaKind).includes(rawKind as MediaKind)
    ? (rawKind as MediaKind)
    : MediaKind.IMAGE;

  const rawVisibility = formData.get("visibility")?.toString() ?? "PUBLIC";
  const visibility: MediaVisibility =
    rawVisibility === "PRIVATE" ? MediaVisibility.PRIVATE : MediaVisibility.PUBLIC;

  return {
    id: nonEmpty(formData, "id"),
    kind,
    title: nullable(formData, "title"),
    alt: nullable(formData, "alt"),
    description: nullable(formData, "description"),
    visibility,
  };
}

function validateDraft(draft: MediaDraft): MediaFormState | null {
  const fieldErrors: NonNullable<MediaFormState["fieldErrors"]> = {};

  if (draft.title && draft.title.length > 300) {
    fieldErrors.title = "Title must be 300 characters or fewer.";
  }
  if (draft.alt && draft.alt.length > 300) {
    fieldErrors.alt = "Alt text must be 300 characters or fewer.";
  }
  if (draft.description && draft.description.length > 2000) {
    fieldErrors.description = "Description must be 2,000 characters or fewer.";
  }
  if (draft.kind === "CV" && draft.visibility === "PUBLIC") {
    fieldErrors.visibility = "CVs are never public — they must stay private.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { error: "Please correct the highlighted fields.", fieldErrors };
  }
  return null;
}

function isMissingRecord(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
}

function isReferencedRecord(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003";
}

async function currentAdminFor(permission: "MEDIA_EDIT" | "MEDIA_DELETE" | "MEDIA_UPLOAD") {
  const current = await assertPermission(permission);
  return current ? { adminId: current.admin.id } : null;
}

async function requestContext() {
  const requestHeaders = await headers();
  return describeRequest(requestHeaders);
}

async function logCtx(admin: { adminId: string }) {
  const { ipAddress, userAgent } = await requestContext();
  return { actorId: admin.adminId, ipAddress, userAgent };
}

/** Update a media record's metadata/visibility (MEDIA_EDIT). */
export async function updateMedia(
  _prev: MediaFormState,
  formData: FormData,
): Promise<MediaFormState> {
  const admin = await currentAdminFor("MEDIA_EDIT");
  if (!admin) return { error: "You are not authorised to edit media." };

  const draft = parseDraft(formData);
  const validation = validateDraft(draft);
  if (validation) return validation;

  const existing = await db.media.findUnique({
    where: { id: draft.id },
    select: { id: true, title: true, visibility: true, kind: true, objectKey: true },
  });
  if (!existing) return { error: "This media record no longer exists." };

  // CV confidentiality: an asset attached to a job application as its CV MUST
  // remain kind=CV / visibility=PRIVATE. Enforced server-side against the DB
  // relationship — never against the (manipulable) `kind` value or the UI.
  const pinned = await assertCvPinned({
    mediaId: draft.id,
    kind: draft.kind,
    visibility: draft.visibility,
  });
  if (!pinned.allowed) return { error: pinned.error };

  const ctx = await logCtx(admin);
  const prevVisibility = existing.visibility;

  try {
    await db.media.update({
      where: { id: draft.id },
      data: {
        kind: draft.kind,
        title: draft.title,
        alt: draft.alt,
        description: draft.description,
        visibility: draft.visibility,
      },
      select: { id: true },
    });

    await logAudit({
      ...ctx,
      action: "MEDIA_UPDATED",
      entityType: "Media",
      entityId: draft.id,
      metadata: { title: draft.title, kind: draft.kind, visibility: draft.visibility },
    });

    if (prevVisibility !== draft.visibility) {
      await logAudit({
        ...ctx,
        action: "MEDIA_VISIBILITY_CHANGED",
        entityType: "Media",
        entityId: draft.id,
        metadata: { from: prevVisibility, to: draft.visibility },
      });
    }

    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This media record no longer exists." };
    }
    return { error: "The media record could not be saved. Please try again." };
  }
}

/** Every scalar field needed to restore a media row after a failed delete. */
const deletionSelect = {
  id: true,
  kind: true,
  url: true,
  alt: true,
  title: true,
  width: true,
  height: true,
  sizeBytes: true,
  mimeType: true,
  objectKey: true,
  originalFilename: true,
  description: true,
  visibility: true,
  uploadedById: true,
  createdAt: true,
  updatedAt: true,
} as const;

/** Build the candidate URL variants checked by the CMS reference guard. */
async function referenceUrlsFor(existing: {
  url: string;
  objectKey: string | null;
}): Promise<string[]> {
  const urls = new Set<string>([existing.url]);
  if (existing.objectKey) {
    try {
      urls.add(publicObjectUrl(existing.objectKey));
    } catch {
      // S3 without a public base URL: nothing derivable, ignore.
    }
  }
  return [...urls];
}

/**
 * Delete a media record AND its stored object (MEDIA_DELETE).
 *
 * Reference checks prevent deleting assets still used by live content.
 * Ordering is safe-compensating: the DB row (the application's source of truth)
 * is removed first, then the object; if object removal fails the row is
 * restored so the system never ends up with an orphaned object or a dangling
 * reference.
 */
/** Register an externally hosted file by URL (no binary upload). */
export async function registerMediaByUrl(
  _prev: MediaFormState,
  formData: FormData,
): Promise<MediaFormState> {
  const admin = await currentAdminFor("MEDIA_UPLOAD");
  if (!admin) return { error: "You are not authorised to add media." };

  const url = nonEmpty(formData, "url");
  const rawKind = formData.get("kind")?.toString() ?? "GENERAL_IMAGE";
  const kind: MediaKind = Object.values(MediaKind).includes(rawKind as MediaKind)
    ? (rawKind as MediaKind)
    : MediaKind.GENERAL_IMAGE;
  const rawVisibility = formData.get("visibility")?.toString() ?? "PUBLIC";
  const visibility: MediaVisibility = rawVisibility === "PRIVATE" ? MediaVisibility.PRIVATE : MediaVisibility.PUBLIC;
  const title = nullable(formData, "title");
  const alt = nullable(formData, "alt");
  const description = nullable(formData, "description");

  const fieldErrors: NonNullable<MediaFormState["fieldErrors"]> = {};
  if (!url) fieldErrors.title = undefined;
  if (!url) return { error: "A file URL is required." };
  if (!isHttpUrl(url)) return { error: "Enter a valid http(s) URL." };
  if (url.length > 2000) return { error: "URL is too long." };
  if (title && title.length > 300) fieldErrors.title = "Title must be 300 characters or fewer.";
  if (alt && alt.length > 300) fieldErrors.alt = "Alt text must be 300 characters or fewer.";
  if (description && description.length > 2000) fieldErrors.description = "Description must be 2,000 characters or fewer.";
  if (kind === "CV" && visibility === "PUBLIC") fieldErrors.visibility = "CVs must stay private.";
  if (Object.keys(fieldErrors).length > 0) return { error: "Please correct the highlighted fields.", fieldErrors };

  const ctx = await logCtx(admin);
  const mimeType = guessMimeFromUrl(url);
  const originalFilename = (() => {
    try { return decodeURIComponent(new URL(url).pathname.split("/").pop() || "") || null; } catch { return null; }
  })();

  try {
    const media = await db.media.create({
      data: {
        kind,
        visibility,
        title: title || originalFilename || "External asset",
        alt,
        description,
        url,
        objectKey: null,
        originalFilename,
        mimeType,
        sizeBytes: null,
        width: null,
        height: null,
        uploadedById: admin.adminId,
      },
      select: { id: true },
    });

    await logAudit({
      ...ctx,
      action: "MEDIA_UPLOADED",
      entityType: "Media",
      entityId: media.id,
      metadata: { kind, visibility, source: "external_url", url },
    });

    return { ok: true, id: media.id };
  } catch {
    return { error: "The media record could not be saved. Please try again." };
  }
}

export async function deleteMedia(formData: FormData): Promise<MediaFormState> {
  const admin = await currentAdminFor("MEDIA_DELETE");
  if (!admin) return { error: "You are not authorised to delete media." };

  const id = nonEmpty(formData, "id");
  if (!id) return { error: "Missing media id." };

  const existing = await db.media.findUnique({
    where: { id },
    select: deletionSelect,
  });
  if (!existing) return { error: "This media record no longer exists." };

  const application = await db.jobApplication.findFirst({
    where: { cvMediaId: id },
    select: { id: true, fullName: true },
  });
  if (application) {
    return {
      error: `${existing.title ?? "This asset"} is attached to the application from ${application.fullName}. Remove the attachment before deleting.`,
    };
  }

  const reference = await mediaReferenceForUrls(await referenceUrlsFor(existing));
  if (reference) {
    return {
      error: `${existing.title ?? "This asset"} is used by the ${reference.model} "${reference.label}". Remove the reference before deleting.`,
    };
  }

  // Direct Media relations (Phase 8 reports; Phase 22 article covers and team
  // photos). Application-level block — `SET NULL` is only a DB safety net.
  const mediaReference = await mediaReferenceForIds([id]);
  if (mediaReference) {
    return {
      error: `${existing.title ?? "This asset"} is used by the ${mediaReference.model} "${mediaReference.label}". Remove the reference before deleting.`,
    };
  }

  const ctx = await logCtx(admin);

  try {
    await db.media.delete({ where: { id } });

    if (existing.objectKey) {
      try {
        await deleteObject(existing.objectKey);
      } catch (error) {
        // Compensate: restore the row so no orphaned object / dangling state
        // is left behind, then surface the failure to the administrator.
        try {
          await db.media.create({ data: { ...existing } });
        } catch (restoreError) {
          console.error("[media] object delete failed AND row restore failed", {
            mediaId: id,
            restoreError,
          });
        }
        console.error("[media] object delete failed; media record restored", error);
        return {
          error:
            "The file could not be removed from storage. The media record was restored and was NOT deleted. Please try again.",
        };
      }
    }

    await logAudit({
      ...ctx,
      action: "MEDIA_DELETED",
      entityType: "Media",
      entityId: id,
      metadata: { title: existing.title, kind: existing.kind, objectKey: existing.objectKey },
    });

    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This media record no longer exists." };
    }
    if (isReferencedRecord(error)) {
      return { error: "This media record is still referenced by live content and cannot be deleted." };
    }
    return { error: "The media record could not be deleted." };
  }
}