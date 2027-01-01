"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import {
  MediaVisibility,
  PublishStatus,
  Prisma,
  type AdminRole,
} from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { placementAllowedKinds } from "@/lib/admin/media-placement";
import { hasPermission, type Permission } from "@/lib/auth/rbac";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { slugify, SLUG_FALLBACK, isValidSlug } from "@/lib/slugify";
import { scheduleIndexNowNotification } from "@/lib/seo/indexnow-notify";
import { publicObjectUrl } from "@/lib/storage";
import type { ReportFormState, ReportDraft } from "@/lib/admin/report-form";

/**
 * Monthly Reports CMS mutations.
 *
 * Every action re-validates the administrator and permission on the server,
 * parses + validates the submitted FormData, persists the row in a single
 * transaction, and writes audit events. Nothing is trusted from the client —
 * the <form> is a progressive-enhancement shell around these Server Actions.
 *
 * Report bodies are stored as Markdown source and sanitized at render time on
 * the public site.
 *
 * Phase 8 — the primary media workflow is the Media Library: the editor picks
 * `MONTHLY_REPORT` Media rows (`coverMediaId`/`pdfMediaId`) and the server
 * re-validates kind + visibility against the DB before persisting. Raw `pdfUrl`
 * / `coverUrl` strings remain a supported legacy path so existing reports keep
 * working. Premium reports REQUIRED a PRIVATE MONTHLY_REPORT object for the
 * PDF; their `pdfUrl` is always null (the PDF is only ever reached through a
 * short-lived signed URL issued by the lead-capture action).
 */

const SUMMARY_LIMIT = 1000;
const BODY_LIMIT = 100_000;
const MAX_ISSUE_NUMBER = 9999;

function nonEmpty(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

function nullable(formData: FormData, key: string): string | null {
  const value = nonEmpty(formData, key);
  return value || null;
}

/** Validate an object-storage PDF URL (http/https only, no shell/credential chars). */
function isValidPdfUrl(value: string | null): boolean {
  if (!value) return true;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  return (parsed.protocol === "https:" || parsed.protocol === "http:") && !/[\s"'<>]/.test(value);
}

/** `yyyy-mm-dd` → Date at UTC midnight, or null when blank/invalid. */
function parseIssueDate(value: string | null): Date | null {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function parseDraft(formData: FormData): ReportDraft {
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
    title: nonEmpty(formData, "title"),
    slug: nonEmpty(formData, "slug"),
    issueLabel: nonEmpty(formData, "issueLabel"),
    summary: nonEmpty(formData, "summary"),
    body: formData.get("body")?.toString() ?? "",
    status,
    authorId: nullable(formData, "authorId"),
    issueDate: nullable(formData, "issueDate"),
    issueNumber: nullable(formData, "issueNumber"),
    isPremium: formData.get("isPremium")?.toString() === "true",
    coverUrl: nullable(formData, "coverUrl"),
    coverMediaId: nullable(formData, "coverMediaId"),
    pdfUrl: nullable(formData, "pdfUrl"),
    pdfMediaId: nullable(formData, "pdfMediaId"),
    pdfLabel: nullable(formData, "pdfLabel"),
    seoTitle: nullable(formData, "seoTitle"),
    seoDescription: nullable(formData, "seoDescription"),
  };
}

function validateDraft(draft: ReportDraft): ReportFormState | null {
  const fieldErrors: NonNullable<ReportFormState["fieldErrors"]> = {};

  if (!draft.title) fieldErrors.title = "A title is required.";
  else if (draft.title.length > 400) fieldErrors.title = "Title must be 400 characters or fewer.";

  if (!draft.slug) {
    fieldErrors.slug = "A slug is required — leave blank to generate it from the title.";
  } else if (!isValidSlug(draft.slug)) {
    fieldErrors.slug = "Slug can only contain lowercase letters, numbers and hyphens.";
  }

  if (!draft.issueLabel) fieldErrors.issueLabel = "An edition/issue label is required (e.g. August 2026).";
  else if (draft.issueLabel.length > 120) fieldErrors.issueLabel = "Issue label must be 120 characters or fewer.";

  if (!draft.summary) fieldErrors.summary = "A summary is required.";
  else if (draft.summary.length > SUMMARY_LIMIT)
    fieldErrors.summary = `Summary must be ${SUMMARY_LIMIT} characters or fewer.`;

  if (!draft.body.trim()) fieldErrors.body = "Report content is required.";
  else if (draft.body.length > BODY_LIMIT)
    fieldErrors.body = `Content must be ${BODY_LIMIT.toLocaleString()} characters or fewer.`;

  if (draft.issueDate && !parseIssueDate(draft.issueDate))
    fieldErrors.issueDate = "Issue date must be a valid date (YYYY-MM-DD) or blank.";

  if (draft.issueNumber) {
    const number = Number(draft.issueNumber);
    if (!Number.isInteger(number) || number < 1 || number > MAX_ISSUE_NUMBER)
      fieldErrors.issueNumber = `Issue number must be a whole number between 1 and ${MAX_ISSUE_NUMBER}.`;
  }

  if (!isValidPdfUrl(draft.pdfUrl)) fieldErrors.pdfUrl = "Enter a valid object-storage URL, or leave it blank.";

  if (Object.keys(fieldErrors).length > 0) {
    return { error: "Please correct the highlighted fields.", fieldErrors };
  }
  return null;
}

function isFirstPublishError(error: unknown): boolean {
  return isUniqueTarget(error, "slug");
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
    return hasPermission(role, "REPORT_PUBLISH")
      ? { allowed: true }
      : { allowed: false, reason: "Publishing requires the REPORT_PUBLISH permission." };
  }
  if (status === PublishStatus.ARCHIVED) {
    return hasPermission(role, "REPORT_DELETE")
      ? { allowed: true }
      : { allowed: false, reason: "Archiving requires the REPORT_DELETE permission." };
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

/** Public render URL for a media-backed asset (kind-agnostic local/S3). */
function renderUrlFor(media: { url: string; objectKey: string | null }): string {
  if (media.objectKey) {
    try {
      return publicObjectUrl(media.objectKey);
    } catch {
      // S3 without a public base URL: fall back to the stored URL.
    }
  }
  return media.url;
}

/**
 * Phase 8 — resolve and validate the Media Library selections against the DB.
 * Returns field errors (kind/visibility mismatch) or the derived URLs. The raw
 * legacy URL fields are only preserved when no media is selected, so old rows
 * (and manually hosted assets) keep working.
 */
async function resolveMediaForDraft(
  draft: ReportDraft,
): Promise<{ state?: ReportFormState; coverUrl: string | null; pdfUrl: string | null }> {
  let coverUrl = draft.coverUrl;
  let pdfUrl = draft.pdfUrl;

  if (draft.coverMediaId) {
    const media = await db.media.findUnique({
      where: { id: draft.coverMediaId },
      select: { kind: true, visibility: true, url: true, objectKey: true },
    });
    if (!media) return { state: { fieldErrors: { coverMediaId: "The selected cover asset no longer exists." } }, coverUrl, pdfUrl };
    if (!placementAllowedKinds("report-cover").includes(media.kind))
      return { state: { fieldErrors: { coverMediaId: "The selected image is not eligible for a report cover." } }, coverUrl, pdfUrl };
    if (media.visibility !== MediaVisibility.PUBLIC)
      return { state: { fieldErrors: { coverMediaId: "Cover media must be public — covers render on the public site." } }, coverUrl, pdfUrl };
    coverUrl = renderUrlFor(media);
  }

  if (draft.pdfMediaId) {
    const media = await db.media.findUnique({
      where: { id: draft.pdfMediaId },
      select: { kind: true, visibility: true, url: true, objectKey: true },
    });
    if (!media) return { state: { fieldErrors: { pdfMediaId: "The selected PDF asset no longer exists." } }, coverUrl, pdfUrl };
    if (!placementAllowedKinds("report-pdf").includes(media.kind))
      return { state: { fieldErrors: { pdfMediaId: "PDF media must be a Monthly Report asset." } }, coverUrl, pdfUrl };

    if (draft.isPremium) {
      // Premium: private object only, delivered via signed URL. Never a public URL.
      if (media.visibility !== MediaVisibility.PRIVATE)
        return { state: { fieldErrors: { pdfMediaId: "Premium PDF media must be private." } }, coverUrl, pdfUrl };
      if (!media.objectKey)
        return { state: { fieldErrors: { pdfMediaId: "Premium PDF media must be an uploaded private object." } }, coverUrl, pdfUrl };
      pdfUrl = null;
    } else {
      if (media.visibility !== MediaVisibility.PUBLIC)
        return { state: { fieldErrors: { pdfMediaId: "Non-premium PDF media must be public so the download link works." } }, coverUrl, pdfUrl };
      pdfUrl = renderUrlFor(media);
    }
  }

  if (draft.isPremium) {
    // A premium edition must never carry a directly-accessible public PDF URL.
    pdfUrl = null;
  }

  return { coverUrl, pdfUrl };
}

const saveSelect = {
  id: true,
  slug: true,
} as const;

/** Create a report (REPORT_CREATE; publish/archive need extra grants). */
export async function createReport(
  _prev: ReportFormState,
  formData: FormData,
): Promise<ReportFormState> {
  const admin = await currentAdminFor("REPORT_CREATE");
  if (!admin) return { error: "You are not authorised to create reports." };

  const draft = parseDraft(formData);
  if (!draft.slug) draft.slug = slugify(draft.title) || SLUG_FALLBACK;

  const validation = validateDraft(draft);
  if (validation) return validation;

  const statusGate = statusPermission(admin.role, draft.status);
  if (!statusGate.allowed) return { error: statusGate.reason };

  const media = await resolveMediaForDraft(draft);
  if (media.state) return media.state;

  const issueDate = draft.issueDate ? parseIssueDate(draft.issueDate) : null;
  const issueNumber = draft.issueNumber ? Number(draft.issueNumber) : null;

  const ctx = await logCtx(admin);

  let createdId: string;
  try {
    const created = await db.$transaction(async (tx) => {
      const row = await tx.monthlyReport.create({
        data: {
          title: draft.title,
          slug: draft.slug,
          issueLabel: draft.issueLabel,
          issueDate,
          issueNumber,
          authorId: draft.authorId,
          isPremium: draft.isPremium,
          summary: draft.summary,
          body: draft.body,
          status: draft.status,
          publishedAt: draft.status === PublishStatus.PUBLISHED ? new Date() : null,
          coverUrl: media.coverUrl,
          coverMediaId: draft.coverMediaId,
          pdfUrl: media.pdfUrl,
          pdfMediaId: draft.pdfMediaId,
          pdfLabel: draft.pdfLabel,
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
        },
        select: saveSelect,
      });
      return row;
    });
    createdId = created.id;

    await logAudit({
      actorId: admin.adminId,
      action: "REPORT_CREATED",
      entityType: "MonthlyReport",
      entityId: created.id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { title: draft.title, slug: draft.slug, issueLabel: draft.issueLabel, status: draft.status, isPremium: draft.isPremium },
    });
    if (draft.status === PublishStatus.PUBLISHED) {
      await logAudit({
        actorId: admin.adminId,
        action: "REPORT_PUBLISHED",
        entityType: "MonthlyReport",
        entityId: created.id,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        metadata: { title: draft.title, slug: draft.slug },
      });
    }
  } catch (error) {
    if (isFirstPublishError(error)) {
      return { fieldErrors: { slug: "This slug is already in use by another report." } };
    }
    return { error: "The report could not be saved. Please try again." };
  }

  // redirect() throws (NEXT_REDIRECT); it must live OUTSIDE the try/catch so
  // the redirect is not swallowed and reported as a save failure.
  scheduleIndexNowNotification([`/reports/${draft.slug}`, "/reports", "/reports/archive", "/reports/current", "/"]);
  redirect(`/admin/reports/${createdId}?created=1`);
}

/** Update an existing report (REPORT_EDIT; publish/archive need extra grants). */
export async function updateReport(
  _prev: ReportFormState,
  formData: FormData,
): Promise<ReportFormState> {
  const admin = await currentAdminFor("REPORT_EDIT");
  if (!admin) return { error: "You are not authorised to edit reports." };

  const draft = parseDraft(formData);
  const id = draft.id;
  if (!id) return { error: "Missing report id." };

  if (!draft.slug) draft.slug = slugify(formData.get("title")?.toString() ?? "") || SLUG_FALLBACK;

  const validation = validateDraft(draft);
  if (validation) return validation;

  const statusGate = statusPermission(admin.role, draft.status);
  if (!statusGate.allowed) return { error: statusGate.reason };

  const media = await resolveMediaForDraft(draft);
  if (media.state) return media.state;

  const existing = await db.monthlyReport.findUnique({
    where: { id },
    select: { id: true, status: true, title: true, slug: true, publishedAt: true },
  });
  if (!existing) return { error: "This report no longer exists." };

  const issueDate = draft.issueDate ? parseIssueDate(draft.issueDate) : null;
  const issueNumber = draft.issueNumber ? Number(draft.issueNumber) : null;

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
      await tx.monthlyReport.update({
        where: { id },
        data: {
          title: draft.title,
          slug: draft.slug,
          issueLabel: draft.issueLabel,
          issueDate,
          issueNumber,
          authorId: draft.authorId,
          isPremium: draft.isPremium,
          summary: draft.summary,
          body: draft.body,
          status: draft.status,
          publishedAt,
          coverUrl: media.coverUrl,
          coverMediaId: draft.coverMediaId,
          pdfUrl: media.pdfUrl,
          pdfMediaId: draft.pdfMediaId,
          pdfLabel: draft.pdfLabel,
          seoTitle: draft.seoTitle,
          seoDescription: draft.seoDescription,
        },
        select: saveSelect,
      });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "REPORT_UPDATED",
      entityType: "MonthlyReport",
      entityId: id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { title: draft.title, slug: draft.slug, issueLabel: draft.issueLabel, status: draft.status, isPremium: draft.isPremium },
    });

    const from = existing.status;
    const to = draft.status;
    if (from !== to) {
      if (to === PublishStatus.PUBLISHED) {
        await logAudit({
          actorId: admin.adminId,
          action: "REPORT_PUBLISHED",
          entityType: "MonthlyReport",
          entityId: id,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          metadata: { title: draft.title, slug: draft.slug },
        });
      } else if (from === PublishStatus.PUBLISHED && to === PublishStatus.DRAFT) {
        await logAudit({
          actorId: admin.adminId,
          action: "REPORT_UNPUBLISHED",
          entityType: "MonthlyReport",
          entityId: id,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          metadata: { title: draft.title, slug: draft.slug },
        });
      } else if (to === PublishStatus.ARCHIVED) {
        await logAudit({
          actorId: admin.adminId,
          action: "REPORT_ARCHIVED",
          entityType: "MonthlyReport",
          entityId: id,
          ipAddress: ctx.ipAddress,
          userAgent: ctx.userAgent,
          metadata: { title: draft.title, slug: draft.slug },
        });
      }
    }

    scheduleIndexNowNotification([`/reports/${draft.slug}`, `/reports/${existing.slug}`, "/reports", "/reports/archive", "/reports/current", "/"]);
    return { ok: true };
  } catch (error) {
    if (isUniqueTarget(error, "slug")) {
      return { fieldErrors: { slug: "This slug is already in use by another report." } };
    }
    if (isMissingRecord(error)) {
      return { error: "This report no longer exists." };
    }
    return { error: "The report could not be saved. Please try again." };
  }
}

/** Dispatcher used by the client editor — routes create vs. edit by `mode`. */
export async function saveReport(
  _prev: ReportFormState,
  formData: FormData,
): Promise<ReportFormState> {
  const mode = formData.get("mode")?.toString();
  if (mode === "create") return createReport(_prev, formData);
  if (mode === "edit") return updateReport(_prev, formData);
  return { error: "Unknown form mode." };
}

/**
 * Publish a report straight from the admin list (REPORT_PUBLISH). Wires the
 * previously-dead `?action=publish` control: an explicit, audited action
 * instead of a misleading query parameter.
 */
export async function publishReport(formData: FormData): Promise<ReportFormState> {
  const admin = await currentAdminFor("REPORT_PUBLISH");
  if (!admin) return { error: "You are not authorised to publish reports." };

  const id = nonEmpty(formData, "id");
  if (!id) return { error: "Missing report id." };

  const existing = await db.monthlyReport.findUnique({
    where: { id },
    select: { id: true, status: true, title: true, slug: true, publishedAt: true },
  });
  if (!existing) return { error: "This report no longer exists." };
  if (existing.status === PublishStatus.PUBLISHED) return { ok: true };

  const ctx = await logCtx(admin);

  try {
    await db.$transaction(async (tx) => {
      await tx.monthlyReport.update({
        where: { id },
        data: {
          status: PublishStatus.PUBLISHED,
          publishedAt: existing.publishedAt ?? new Date(),
        },
        select: saveSelect,
      });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "REPORT_PUBLISHED",
      entityType: "MonthlyReport",
      entityId: id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { title: existing.title, slug: existing.slug },
    });

    scheduleIndexNowNotification([`/reports/${existing.slug}`, "/reports", "/reports/archive", "/reports/current", "/"]);
    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This report no longer exists." };
    }
    return { error: "The report could not be published. Please try again." };
  }
}

/** Hard-delete a report (REPORT_DELETE). Archive is preferred for published content. */
export async function deleteReport(formData: FormData): Promise<ReportFormState> {
  const admin = await currentAdminFor("REPORT_DELETE");
  if (!admin) return { error: "You are not authorised to delete reports." };

  const id = nonEmpty(formData, "id");
  if (!id) return { error: "Missing report id." };

  const existing = await db.monthlyReport.findUnique({
    where: { id },
    select: { id: true, title: true, slug: true },
  });
  if (!existing) return { error: "This report no longer exists." };

  const ctx = await logCtx(admin);

  try {
    await db.$transaction(async (tx) => {
      await tx.monthlyReport.delete({ where: { id } });
    });

    await logAudit({
      actorId: admin.adminId,
      action: "REPORT_DELETED",
      entityType: "MonthlyReport",
      entityId: id,
      ipAddress: ctx.ipAddress,
      userAgent: ctx.userAgent,
      metadata: { title: existing.title, slug: existing.slug },
    });

    scheduleIndexNowNotification([`/reports/${existing.slug}`, "/reports", "/reports/archive", "/reports/current", "/"]);
    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) {
      return { error: "This report no longer exists." };
    }
    return { error: "The report could not be deleted." };
  }
}