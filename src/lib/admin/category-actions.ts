"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import type { Permission } from "@/lib/auth/rbac";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { slugify, SLUG_FALLBACK, isValidSlug } from "@/lib/slugify";
import type { CategoryDraft, CategoryFormState } from "@/lib/admin/category-form";

/**
 * Categories CMS mutations (Phase 14).
 *
 * Every action re-validates the administrator and permission on the server,
 * parses + validates the submitted FormData, persists the row(s) in a single
 * transaction, and writes audit events. Nothing is trusted from the client —
 * the <form> is a progressive-enhancement shell around these Server Actions.
 *
 * Delete protection: a category referenced by one or more articles can never
 * be hard-deleted — the request is refused server-side (the `ON DELETE
 * RESTRICT` constraint remains the final safety net).
 */

const NAME_LIMIT = 200;
const MAX_ORDER = 10_000;

function nonEmpty(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

function nullable(formData: FormData, key: string): string | null {
  const value = nonEmpty(formData, key);
  return value || null;
}

function parseOrder(formData: FormData): number {
  return Number.parseInt(formData.get("order")?.toString() ?? "0", 10) || 0;
}

function parseDraft(formData: FormData): CategoryDraft {
  return {
    id: nullable(formData, "id") ?? undefined,
    name: nonEmpty(formData, "name"),
    slug: nonEmpty(formData, "slug"),
    order: parseOrder(formData),
  };
}

function validateDraft(draft: CategoryDraft): CategoryFormState | null {
  const fieldErrors: NonNullable<CategoryFormState["fieldErrors"]> = {};

  if (!draft.name) fieldErrors.name = "A name is required.";
  else if (draft.name.length > NAME_LIMIT) fieldErrors.name = `Name must be ${NAME_LIMIT} characters or fewer.`;

  if (!draft.slug) {
    fieldErrors.slug = "A slug is required — leave blank to generate it from the name.";
  } else if (!isValidSlug(draft.slug)) {
    fieldErrors.slug = "Slug can only contain lowercase letters, numbers and hyphens.";
  }

  if (!Number.isFinite(draft.order) || draft.order < 0 || draft.order > MAX_ORDER) {
    fieldErrors.order = `Display order must be a number between 0 and ${MAX_ORDER.toLocaleString()}.`;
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

/** The foreign-key violation Prisma raises when a RESTRICT constraint rejects a delete. */
function isForeignKeyConstraint(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003";
}

/** Create a category (CATEGORY_CREATE). */
export async function createCategory(
  _prev: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState> {
  const admin = await currentAdminFor("CATEGORY_CREATE");
  if (!admin) return { error: "You are not authorised to create categories." };

  const draft = parseDraft(formData);
  if (!draft.slug) draft.slug = slugify(draft.name) || SLUG_FALLBACK;

  const validation = validateDraft(draft);
  if (validation) return validation;

  const { ipAddress, userAgent } = await requestContext();

  let createdId: string;
  try {
    const created = await db.$transaction(async (tx) => {
      return tx.category.create({
        data: { name: draft.name, slug: draft.slug, order: draft.order },
        select: { id: true },
      });
    });
    createdId = created.id;

    await logAudit({
      actorId: admin.adminId,
      action: "CATEGORY_CREATED",
      entityType: "Category",
      entityId: created.id,
      ipAddress,
      userAgent,
      metadata: { name: draft.name, slug: draft.slug, order: draft.order },
    });
  } catch (error) {
    if (isUniqueTarget(error, "slug")) {
      return { fieldErrors: { slug: "This slug is already in use by another category." } };
    }
    return { error: "The category could not be saved. Please try again." };
  }

  // redirect() throws (NEXT_REDIRECT); it must live OUTSIDE the try/catch so
  // the redirect is not swallowed and reported as a save failure.
  redirect(`/admin/categories/${createdId}?created=1`);
}

/** Update an existing category (CATEGORY_EDIT). */
export async function updateCategory(
  _prev: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState> {
  const admin = await currentAdminFor("CATEGORY_EDIT");
  if (!admin) return { error: "You are not authorised to edit categories." };

  const draft = parseDraft(formData);
  const id = draft.id;
  if (!id) return { error: "Missing category id." };

  if (!draft.slug) draft.slug = slugify(formData.get("name")?.toString() ?? "") || SLUG_FALLBACK;

  const validation = validateDraft(draft);
  if (validation) return validation;

  const existing = await db.category.findUnique({
    where: { id },
    select: { id: true, name: true, slug: true, order: true },
  });
  if (!existing) return { error: "This category no longer exists." };

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction(async (tx) => {
      await tx.category.update({
        where: { id },
        data: { name: draft.name, slug: draft.slug, order: draft.order },
        select: { id: true },
      });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "CATEGORY_UPDATED",
      entityType: "Category",
      entityId: id,
      ipAddress,
      userAgent,
      metadata: {
        name: draft.name,
        slug: draft.slug,
        orderFrom: existing.order,
        orderTo: draft.order,
      },
    });

    return { ok: true };
  } catch (error) {
    if (isUniqueTarget(error, "slug")) {
      return { fieldErrors: { slug: "This slug is already in use by another category." } };
    }
    if (isMissingRecord(error)) {
      return { error: "This category no longer exists." };
    }
    return { error: "The category could not be saved. Please try again." };
  }
}

/** Dispatcher used by the client editor — routes create vs. edit by `mode`. */
export async function saveCategory(
  _prev: CategoryFormState,
  formData: FormData,
): Promise<CategoryFormState> {
  const mode = formData.get("mode")?.toString();
  if (mode === "create") return createCategory(_prev, formData);
  if (mode === "edit") return updateCategory(_prev, formData);
  return { error: "Unknown form mode." };
}

/**
 * Move a category one position up or down in the public order
 * (CATEGORY_REORDER). Re-computes the whole sequence and renumbers it
 * sequentially (1-based) so order values stay unique and deterministic.
 */
export async function moveCategory(formData: FormData): Promise<CategoryFormState> {
  const admin = await currentAdminFor("CATEGORY_REORDER");
  if (!admin) return { error: "You are not authorised to reorder categories." };

  const id = nonEmpty(formData, "id");
  const direction = nonEmpty(formData, "direction");
  if (!id) return { error: "Missing category id." };
  if (direction !== "up" && direction !== "down") return { error: "Invalid move direction." };

  const rows = await db.category.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true, order: true },
  });
  if (rows.length < 2) return { ok: true };

  const index = rows.findIndex((row) => row.id === id);
  if (index === -1) return { error: "This category no longer exists." };

  const target = direction === "up" ? index - 1 : index + 1;
  if (target < 0 || target >= rows.length) return { ok: true }; // already at an edge

  const mover = rows[index];
  const orderFrom = mover.order;
  const reordered = [...rows];
  reordered.splice(index, 1);
  reordered.splice(target, 0, mover);

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction(async (tx) => {
      for (const [position, row] of reordered.entries()) {
        if (row.order !== position + 1) {
          await tx.category.update({
            where: { id: row.id },
            data: { order: position + 1 },
            select: { id: true },
          });
        }
      }
    });
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This category no longer exists." };
    }
    return { error: "The categories could not be reordered. Please try again." };
  }

  const newIndex = reordered.findIndex((row) => row.id === id);
  await logAudit({
    actorId: admin.adminId,
    action: "CATEGORY_UPDATED",
    entityType: "Category",
    entityId: id,
    ipAddress,
    userAgent,
    metadata: { name: mover.name, slug: mover.slug, orderFrom, orderTo: newIndex + 1 },
  });

  return { ok: true };
}

/**
 * Hard-delete a category (CATEGORY_DELETE). Refused while any article remains
 * classified under it — reassign those articles first. The DB `ON DELETE
 * RESTRICT` constraint backs this up against races.
 */
export async function deleteCategory(formData: FormData): Promise<CategoryFormState> {
  const admin = await currentAdminFor("CATEGORY_DELETE");
  if (!admin) return { error: "You are not authorised to delete categories." };

  const id = nonEmpty(formData, "id");
  if (!id) return { error: "Missing category id." };

  // Load the row for the audit record before it is gone.
  const existing = await db.category.findUnique({
    where: { id },
    select: { id: true, name: true, slug: true },
  });
  if (!existing) return { error: "This category no longer exists." };

  // Reference-aware delete guard: categories are a required FK on articles, so
  // a hard delete would strand those rows. Refuse with a clear message.
  const assigned = await db.article.count({ where: { categoryId: id } });
  if (assigned > 0) {
    return {
      error: `This category is used by ${assigned} ${
        assigned === 1 ? "article" : "articles"
      } and cannot be deleted. Reassign those articles to another category first.`,
    };
  }

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction(async (tx) => {
      await tx.category.delete({ where: { id } });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "CATEGORY_DELETED",
      entityType: "Category",
      entityId: id,
      ipAddress,
      userAgent,
      metadata: { name: existing.name, slug: existing.slug, articleCount: 0 },
    });

    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This category no longer exists." };
    }
    if (isForeignKeyConstraint(error)) {
      // An article was assigned between the pre-check and the delete.
      return {
        error: "This category is used by articles and cannot be deleted. Reassign those articles to another category first.",
      };
    }
    return { error: "The category could not be deleted." };
  }
}