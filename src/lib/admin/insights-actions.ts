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
import type { ArticleFormState, ArticleDraft } from "@/lib/admin/article-form";
import {
  isMediaIntentMode,
  resolveMediaIntent,
  type MediaResolution,
} from "@/lib/admin/media-resolution";

/**
 * Insights CMS mutations.
 *
 * Every action re-validates the administrator and permission on the server,
 * parses + validates the submitted FormData, persists the row and its
 * category/tag relationships in a single transaction, and writes audit events.
 * Nothing is trusted from the client — the <form> is a progressive-enhancement
 * shell around these Server Actions.
 *
 * Article bodies are stored as Markdown source and sanitized at render time on
 * the public site; they are never stored as raw HTML.
 */

const MAX_TAGS = 24;
const EXCERPT_LIMIT = 500;
const BODY_LIMIT = 80_000;

function nonEmpty(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

function nullable(formData: FormData, key: string): string | null {
  const value = nonEmpty(formData, key);
  return value || null;
}

function parseDraft(formData: FormData): ArticleDraft {
  const rawStatus = formData.get("status")?.toString() ?? "DRAFT";
  const status: PublishStatus = [
    PublishStatus.DRAFT,
    PublishStatus.PUBLISHED,
    PublishStatus.ARCHIVED,
  ].includes(rawStatus as PublishStatus)
    ? (rawStatus as PublishStatus)
    : PublishStatus.DRAFT;

  const rawMode = formData.get("coverImageMode")?.toString() ?? "preserve";
  const coverImageMode: ArticleDraft["coverImageMode"] = isMediaIntentMode(rawMode)
    ? rawMode
    : "preserve";

  return {
    id: nullable(formData, "id") ?? undefined,
    title: nonEmpty(formData, "title"),
    slug: nonEmpty(formData, "slug"),
    excerpt: nonEmpty(formData, "excerpt"),
    body: formData.get("body")?.toString() ?? "",
    authorId: nonEmpty(formData, "authorId"),
    categoryId: nonEmpty(formData, "categoryId"),
    tagIds: [
      ...new Set(formData.getAll("tagIds").map((id) => id.toString().trim()).filter(Boolean)),
    ].slice(0, MAX_TAGS),
    status,
    coverUrl: nullable(formData, "coverUrl"),
    coverMediaId: nullable(formData, "coverMediaId"),
    coverImageMode,
    coverAlt: nullable(formData, "coverAlt"),
    seoTitle: nullable(formData, "seoTitle"),
    seoDescription: nullable(formData, "seoDescription"),
  };
}

/**
 * Resolve the cover image intent against the DB and fold the outcome into the
 * article payload. On failure, returns the field error for the picker.
 */
async function resolveCoverForSave(
  draft: ArticleDraft,
  existingMediaId: string | null,
): Promise<
  { ok: true; coverUrl: string | null; coverMediaId: string | null } | { ok: false; state: ArticleFormState }
> {
  const resolution: MediaResolution | null = await resolveMediaIntent(
    "article-cover",
    { mode: draft.coverImageMode, mediaId: draft.coverMediaId, legacyUrl: draft.coverUrl },
    existingMediaId,
  );
  if (!resolution.ok) {
    return {
      ok: false,
      state: {
        error: "Please correct the highlighted fields.",
        fieldErrors: { coverMediaId: resolution.error },
      },
    };
  }
  return { ok: true, coverUrl: resolution.url, coverMediaId: resolution.mediaId };
}

function validateDraft(draft: ArticleDraft): ArticleFormState | null {
  const fieldErrors: NonNullable<ArticleFormState["fieldErrors"]> = {};

  if (!draft.title) fieldErrors.title = "A title is required.";
  else if (draft.title.length > 400) fieldErrors.title = "Title must be 400 characters or fewer.";

  if (!draft.slug) {
    fieldErrors.slug = "A slug is required — leave blank to generate it from the title.";
  } else if (!isValidSlug(draft.slug)) {
    fieldErrors.slug = "Slug can only contain lowercase letters, numbers and hyphens.";
  }

  if (!draft.excerpt) fieldErrors.excerpt = "An excerpt/summary is required.";
  else if (draft.excerpt.length > EXCERPT_LIMIT)
    fieldErrors.excerpt = `Excerpt must be ${EXCERPT_LIMIT} characters or fewer.`;

  if (!draft.body.trim()) fieldErrors.body = "Article content is required.";
  else if (draft.body.length > BODY_LIMIT)
    fieldErrors.body = `Content must be ${BODY_LIMIT.toLocaleString()} characters or fewer.`;

  if (!draft.authorId) fieldErrors.authorId = "Select an author.";
  if (!draft.categoryId) fieldErrors.categoryId = "Select a category.";

  if (draft.tagIds.length > MAX_TAGS) fieldErrors.tagIds = "Too many tags selected.";

  if (Object.keys(fieldErrors).length > 0) {
    return { error: "Please correct the highlighted fields.", fieldErrors };
  }
  return null;
}

async function requireLookups(draft: ArticleDraft): Promise<string | null> {
  const [author, category] = await Promise.all([
    draft.authorId
      ? db.teamMember.findUnique({ where: { id: draft.authorId }, select: { id: true } })
      : Promise.resolve(null),
    draft.categoryId
      ? db.category.findUnique({ where: { id: draft.categoryId }, select: { id: true } })
      : Promise.resolve(null),
  ]);
  if (draft.authorId && !author) return "The selected author does not exist.";
  if (draft.categoryId && !category) return "The selected category does not exist.";
  if (draft.tagIds.length > 0) {
    const count = await db.tag.count({ where: { id: { in: draft.tagIds } } });
    if (count !== draft.tagIds.length) return "One or more selected tags no longer exist.";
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

/** Resolve the permission an action needs based on the target publish status. */
function statusPermission(
  role: AdminRole,
  status: PublishStatus,
): { allowed: boolean; reason?: string } {
  if (status === PublishStatus.PUBLISHED) {
    return hasPermission(role, "INSIGHT_PUBLISH")
      ? { allowed: true }
      : { allowed: false, reason: "Publishing requires the INSIGHT_PUBLISH permission." };
  }
  if (status === PublishStatus.ARCHIVED) {
    return hasPermission(role, "INSIGHT_DELETE")
      ? { allowed: true }
      : { allowed: false, reason: "Archiving requires the INSIGHT_DELETE permission." };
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

/** Create an article (INSIGHT_CREATE; publish/archive need extra grants). */
export async function createArticle(
  _prev: ArticleFormState,
  formData: FormData,
): Promise<ArticleFormState> {
  const admin = await currentAdminFor("INSIGHT_CREATE");
  if (!admin) return { error: "You are not authorised to create articles." };

  const draft = parseDraft(formData);
  if (!draft.slug) draft.slug = slugify(draft.title) || SLUG_FALLBACK;

  const validation = validateDraft(draft);
  if (validation) return validation;

  const statusGate = statusPermission(admin.role, draft.status);
  if (!statusGate.allowed) return { error: statusGate.reason };

  const lookups = await requireLookups(draft);
  if (lookups) return { error: lookups };

  const cover = await resolveCoverForSave(draft, null);
  if (!cover.ok) return cover.state;

  const ctx = await logCtx(admin);

  let createdId: string;
  try {
    const created = await db.$transaction(async (tx) => {
      const row = await tx.article.create({
        data: {
          title: draft.title,
          slug: draft.slug,
          excerpt: draft.excerpt,
          body: draft.body,
          authorId: draft.authorId,
          categoryId: draft.categoryId,
          status: draft.status,
          publishedAt: draft.status === PublishStatus.PUBLISHED ? new Date() : null,
          coverUrl: cover.coverUrl,
          coverMediaId: cover.coverMediaId,
          coverAlt: draft.coverAlt,
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
          tags: { connect: draft.tagIds.map((id) => ({ id })) },
        },
        select: { id: true },
      });
      return row;
    });
    createdId = created.id;

    await logAudit({
      actorId: admin.adminId,
      action: "ARTICLE_CREATED",
      entityType: "Article",
      entityId: created.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { title: draft.title, slug: draft.slug, status: draft.status },
    });
    if (draft.status === PublishStatus.PUBLISHED) {
      await logAudit({
        actorId: admin.adminId,
        action: "ARTICLE_PUBLISHED",
        entityType: "Article",
        entityId: created.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        metadata: { title: draft.title, slug: draft.slug },
      });
    }
  } catch (error) {
    if (isUniqueTarget(error, "slug")) {
      return { fieldErrors: { slug: "This slug is already in use by another article." } };
    }
    return { error: "The article could not be saved. Please try again." };
  }

  // redirect() throws (NEXT_REDIRECT); it must live OUTSIDE the try/catch so
  // the redirect is not swallowed and reported as a save failure.
  scheduleIndexNowNotification([`/insights/${draft.slug}`, "/insights", "/"]);
  redirect(`/admin/insights/${createdId}?created=1`);
}

/** Update an existing article (INSIGHT_EDIT; publish/archive need extra grants). */
export async function updateArticle(
  _prev: ArticleFormState,
  formData: FormData,
): Promise<ArticleFormState> {
  const admin = await currentAdminFor("INSIGHT_EDIT");
  if (!admin) return { error: "You are not authorised to edit articles." };

  const draft = parseDraft(formData);
  const id = draft.id;
  if (!id) return { error: "Missing article id." };

  if (!draft.slug) draft.slug = slugify(formData.get("title")?.toString() ?? "") || SLUG_FALLBACK;

  const validation = validateDraft(draft);
  if (validation) return validation;

  const statusGate = statusPermission(admin.role, draft.status);
  if (!statusGate.allowed) return { error: statusGate.reason };

  const lookups = await requireLookups(draft);
  if (lookups) return { error: lookups };

  const existing = await db.article.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      title: true,
      slug: true,
      publishedAt: true,
      coverMediaId: true,
    },
  });
  if (!existing) return { error: "This article no longer exists." };

  const cover = await resolveCoverForSave(draft, existing.coverMediaId);
  if (!cover.ok) return cover.state;

  const ctx = await logCtx(admin);

  try {
    await db.$transaction(async (tx) => {
      const to = draft.status;
      let publishedAt = existing.publishedAt;
      if (to === PublishStatus.PUBLISHED && existing.status !== PublishStatus.PUBLISHED) {
        publishedAt = new Date();
      } else if (to === PublishStatus.DRAFT && existing.status === PublishStatus.PUBLISHED) {
        publishedAt = null;
      }
      await tx.article.update({
        where: { id },
        data: {
          title: draft.title,
          slug: draft.slug,
          excerpt: draft.excerpt,
          body: draft.body,
          authorId: draft.authorId,
          categoryId: draft.categoryId,
          status: draft.status,
          publishedAt,
          coverUrl: cover.coverUrl,
          coverMediaId: cover.coverMediaId,
          coverAlt: draft.coverAlt,
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
          tags: { set: draft.tagIds.map((tagId) => ({ id: tagId })) },
        },
        select: { id: true },
      });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "ARTICLE_UPDATED",
      entityType: "Article",
      entityId: id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { title: draft.title, slug: draft.slug, status: draft.status },
    });

    const from = existing.status;
    const to = draft.status;
    if (from !== to) {
      if (to === PublishStatus.PUBLISHED) {
        await logAudit({
          actorId: admin.adminId,
          action: "ARTICLE_PUBLISHED",
          entityType: "Article",
          entityId: id,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          metadata: { title: draft.title, slug: draft.slug },
        });
      } else if (from === PublishStatus.PUBLISHED && to === PublishStatus.DRAFT) {
        await logAudit({
          actorId: admin.adminId,
          action: "ARTICLE_UNPUBLISHED",
          entityType: "Article",
          entityId: id,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          metadata: { title: draft.title, slug: draft.slug },
        });
      } else if (to === PublishStatus.ARCHIVED) {
        await logAudit({
          actorId: admin.adminId,
          action: "ARTICLE_ARCHIVED",
          entityType: "Article",
          entityId: id,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          metadata: { title: draft.title, slug: draft.slug },
        });
      }
    }

    scheduleIndexNowNotification([`/insights/${draft.slug}`, `/insights/${existing.slug}`, "/insights", "/"]);
    return { ok: true };
  } catch (error) {
    if (isUniqueTarget(error, "slug")) {
      return { fieldErrors: { slug: "This slug is already in use by another article." } };
    }
    if (isMissingRecord(error)) {
      return { error: "This article no longer exists." };
    }
    return { error: "The article could not be saved. Please try again." };
  }
}

/** Dispatcher used by the client editor — routes create vs. edit by `mode`. */
export async function saveArticle(
  _prev: ArticleFormState,
  formData: FormData,
): Promise<ArticleFormState> {
  const mode = formData.get("mode")?.toString();
  if (mode === "create") return createArticle(_prev, formData);
  if (mode === "edit") return updateArticle(_prev, formData);
  return { error: "Unknown form mode." };
}

/** Hard-delete an article (INSIGHT_DELETE). Archive is preferred for published content. */
export async function deleteArticle(formData: FormData): Promise<ArticleFormState> {
  const admin = await currentAdminFor("INSIGHT_DELETE");
  if (!admin) return { error: "You are not authorised to delete articles." };

  const id = nonEmpty(formData, "id");
  if (!id) return { error: "Missing article id." };

  const existing = await db.article.findUnique({
    where: { id },
    select: { id: true, title: true, slug: true },
  });
  if (!existing) return { error: "This article no longer exists." };

  const ctx = await logCtx(admin);

  try {
    await db.$transaction(async (tx) => {
      await tx.article.delete({ where: { id } });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "ARTICLE_DELETED",
      entityType: "Article",
      entityId: id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { title: existing.title, slug: existing.slug },
    });

    scheduleIndexNowNotification([`/insights/${existing.slug}`, "/insights", "/"]);
    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This article no longer exists." };
    }
    return { error: "The article could not be deleted." };
  }
}