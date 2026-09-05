"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import type { Permission } from "@/lib/auth/rbac";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { slugify, SLUG_FALLBACK, isValidSlug } from "@/lib/slugify";
import type { TagDraft, TagFormState } from "@/lib/admin/tag-form";

/**
 * Tags CMS mutations (Phase 14).
 *
 * Every action re-validates the administrator and permission on the server,
 * parses + validates the submitted FormData, persists the row, and writes
 * audit events. Nothing is trusted from the client.
 *
 * Delete is permitted and safe: the implicit `_ArticleToTag` join table uses
 * cascading foreign keys, so deleting a tag automatically detaches it from
 * every article without touching the articles themselves.
 */

const NAME_LIMIT = 200;

function nonEmpty(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

function nullable(formData: FormData, key: string): string | null {
  const value = nonEmpty(formData, key);
  return value || null;
}

function parseDraft(formData: FormData): TagDraft {
  return {
    id: nullable(formData, "id") ?? undefined,
    name: nonEmpty(formData, "name"),
    slug: nonEmpty(formData, "slug"),
  };
}

function validateDraft(draft: TagDraft): TagFormState | null {
  const fieldErrors: NonNullable<TagFormState["fieldErrors"]> = {};

  if (!draft.name) fieldErrors.name = "A name is required.";
  else if (draft.name.length > NAME_LIMIT) fieldErrors.name = `Name must be ${NAME_LIMIT} characters or fewer.`;

  if (!draft.slug) {
    fieldErrors.slug = "A slug is required — leave blank to generate it from the name.";
  } else if (!isValidSlug(draft.slug)) {
    fieldErrors.slug = "Slug can only contain lowercase letters, numbers and hyphens.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { error: "Please correct the highlighted fields.", fieldErrors };
  }
  return null;
}

async function currentAdminFor(permission: Permission): Promise<{ adminId: string } | null> {
  const current = await assertPermission(permission);
  return current ? { adminId: current.admin.id } : null;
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

/** Create a tag (TAG_CREATE). */
export async function createTag(
  _prev: TagFormState,
  formData: FormData,
): Promise<TagFormState> {
  const admin = await currentAdminFor("TAG_CREATE");
  if (!admin) return { error: "You are not authorised to create tags." };

  const draft = parseDraft(formData);
  if (!draft.slug) draft.slug = slugify(draft.name) || SLUG_FALLBACK;

  const validation = validateDraft(draft);
  if (validation) return validation;

  const { ipAddress, userAgent } = await requestContext();

  let createdId: string;
  try {
    const created = await db.$transaction(async (tx) => {
      return tx.tag.create({
        data: { name: draft.name, slug: draft.slug },
        select: { id: true },
      });
    });
    createdId = created.id;

    await logAudit({
      actorId: admin.adminId,
      action: "TAG_CREATED",
      entityType: "Tag",
      entityId: created.id,
      ipAddress,
      userAgent,
      metadata: { name: draft.name, slug: draft.slug },
    });
  } catch (error) {
    if (isUniqueTarget(error, "slug")) {
      return { fieldErrors: { slug: "This slug is already in use by another tag." } };
    }
    return { error: "The tag could not be saved. Please try again." };
  }

  // redirect() throws (NEXT_REDIRECT); it must live OUTSIDE the try/catch so
  // the redirect is not swallowed and reported as a save failure.
  redirect(`/admin/tags/${createdId}?created=1`);
}

/** Update an existing tag (TAG_EDIT). */
export async function updateTag(
  _prev: TagFormState,
  formData: FormData,
): Promise<TagFormState> {
  const admin = await currentAdminFor("TAG_EDIT");
  if (!admin) return { error: "You are not authorised to edit tags." };

  const draft = parseDraft(formData);
  const id = draft.id;
  if (!id) return { error: "Missing tag id." };

  if (!draft.slug) draft.slug = slugify(formData.get("name")?.toString() ?? "") || SLUG_FALLBACK;

  const validation = validateDraft(draft);
  if (validation) return validation;

  const existing = await db.tag.findUnique({
    where: { id },
    select: { id: true, name: true, slug: true },
  });
  if (!existing) return { error: "This tag no longer exists." };

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction(async (tx) => {
      await tx.tag.update({
        where: { id },
        data: { name: draft.name, slug: draft.slug },
        select: { id: true },
      });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "TAG_UPDATED",
      entityType: "Tag",
      entityId: id,
      ipAddress,
      userAgent,
      metadata: { name: draft.name, slug: draft.slug },
    });

    return { ok: true };
  } catch (error) {
    if (isUniqueTarget(error, "slug")) {
      return { fieldErrors: { slug: "This slug is already in use by another tag." } };
    }
    if (isMissingRecord(error)) {
      return { error: "This tag no longer exists." };
    }
    return { error: "The tag could not be saved. Please try again." };
  }
}

/** Dispatcher used by the client editor — routes create vs. edit by `mode`. */
export async function saveTag(
  _prev: TagFormState,
  formData: FormData,
): Promise<TagFormState> {
  const mode = formData.get("mode")?.toString();
  if (mode === "create") return createTag(_prev, formData);
  if (mode === "edit") return updateTag(_prev, formData);
  return { error: "Unknown form mode." };
}

/**
 * Hard-delete a tag (TAG_DELETE). The `_ArticleToTag` cascade automatically
 * detaches the tag from its articles; articles are never touched.
 */
export async function deleteTag(formData: FormData): Promise<TagFormState> {
  const admin = await currentAdminFor("TAG_DELETE");
  if (!admin) return { error: "You are not authorised to delete tags." };

  const id = nonEmpty(formData, "id");
  if (!id) return { error: "Missing tag id." };

  // Load the row + assignment count for the audit record before the tag goes.
  const existing = await db.tag.findUnique({
    where: { id },
    select: { id: true, name: true, slug: true, _count: { select: { articles: true } } },
  });
  if (!existing) return { error: "This tag no longer exists." };

  const assigned = existing._count.articles;

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction(async (tx) => {
      await tx.tag.delete({ where: { id } });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "TAG_DELETED",
      entityType: "Tag",
      entityId: id,
      ipAddress,
      userAgent,
      metadata: { name: existing.name, slug: existing.slug, articleCount: assigned },
    });

    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This tag no longer exists." };
    }
    return { error: "The tag could not be deleted." };
  }
}