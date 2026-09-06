"use server";

import { headers } from "next/headers";
import { MediaKind, MediaVisibility, PublishStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { storageConfigError } from "@/lib/storage/config";
import { signedObjectUrl } from "@/lib/storage";
import {
  PREMIUM_LEAD_FIELD_LIMITS,
  PREMIUM_LEAD_LIMITS,
  isValidLeadEmail,
  normalizeLeadEmail,
} from "@/lib/leads/limits";
import { createAdminNotifications, activeAdminIdsWithPermission } from "@/lib/notifications/service";
import { truncateLabel } from "@/lib/notifications/types";
import { AdminNotificationType } from "@prisma/client";

/**
 * Premium PDF gated download (Phase 8).
 *
 * The only public entry point that issues a signed URL for a premium report's
 * PDF. This is a genuine server-side access boundary:
 *
 *   1. The client supplies ONLY the report slug — never a media id, object key
 *      or URL. The media row is resolved from the report row.
 *   2. Validates: report exists + PUBLISHED + isPremium; its linked PDF media
 *      is `MONTHLY_REPORT`, `PRIVATE`, and carries an object key.
 *   3. Validates the submitted lead details (name/email/organisation).
 *   4. Persists a durable ReportDownloadLead row in the same transaction as a
 *      gate: a download only proceeds once the record is written.
 *   5. Issues a short-lived signed URL (5 minutes) scoped to that object and
 *      logs a REPORT_PDF_DOWNLOADED audit event.
 *
 * Because the media id/key is derived server-side from the slug, substituting
 * identifiers in a request cannot yield another report's PDF. Premium objects
 * are private and are never reachable through `/api/storage/public` without a
 * valid, unexpired signature.
 */

const SIGNED_URL_TTL_SECONDS = 300;

export type PremiumDownloadFieldErrors = {
  name?: string;
  email?: string;
  organisation?: string;
  report?: string;
};

export type PremiumDownloadState = {
  /** When true, `downloadUrl` holds a short-lived signed download link. */
  ok?: boolean;
  downloadUrl?: string;
  filename?: string;
  error?: string;
  fieldErrors?: PremiumDownloadFieldErrors;
};

function trim(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

function isValidEmail(value: string): boolean {
  return isValidLeadEmail(value);
}

/**
 * Server action used by the public premium-download form. Returns the state
 * (errors, or a signed download URL) to the client form; nothing about the
 * underlying object key or private URL is ever returned.
 */
export async function requestPremiumPdfDownload(
  _prev: PremiumDownloadState,
  formData: FormData,
): Promise<PremiumDownloadState> {
  const configError = storageConfigError();
  if (configError) {
    console.error("[reports] storage misconfiguration during premium download", configError);
    return { error: "Downloads are temporarily unavailable." };
  }

  const slug = trim(formData, "slug");
  if (!slug) return { error: "Missing report reference." };

  const name = trim(formData, "name");
  const email = trim(formData, "email");
  const organisation = trim(formData, "organisation") || null;

  const fieldErrors: PremiumDownloadFieldErrors = {};
  if (!name) fieldErrors.name = "Your name is required.";
  else if (name.length > PREMIUM_LEAD_FIELD_LIMITS.name)
    fieldErrors.name = `Name must be ${PREMIUM_LEAD_FIELD_LIMITS.name} characters or fewer.`;
  if (!email) fieldErrors.email = "Your email is required.";
  else if (!isValidEmail(email)) fieldErrors.email = "Enter a valid email address.";
  if (organisation && organisation.length > PREMIUM_LEAD_FIELD_LIMITS.organisation)
    fieldErrors.organisation = `Organisation must be ${PREMIUM_LEAD_FIELD_LIMITS.organisation} characters or fewer.`;
  if (Object.keys(fieldErrors).length > 0) {
    return { error: "Please correct the highlighted fields.", fieldErrors };
  }

  const requestHeaders = await headers();
  const { ipAddress, userAgent } = describeRequest(requestHeaders);
  const ip = clientIp(requestHeaders);

  const ipLimit = consumeRateLimit(`premium-lead:ip:${ip}`, PREMIUM_LEAD_LIMITS.perIp);
  if (!ipLimit.ok) {
    return {
      error: `Too many download requests from your network. Please try again in ${Math.ceil(
        ipLimit.retryAfterSeconds / 60,
      )} minute${ipLimit.retryAfterSeconds > 60 ? "s" : ""}.`,
    };
  }

  const normalizedEmail = normalizeLeadEmail(email);
  const emailLimit = consumeRateLimit(`premium-lead:email:${normalizedEmail}`, PREMIUM_LEAD_LIMITS.perEmail);
  if (!emailLimit.ok) {
    return {
      error: "Too many download requests from this email address. Please try again later.",
    };
  }

  const report = await db.monthlyReport.findUnique({
    where: { slug },
    select: {
      id: true,
      title: true,
      slug: true,
      status: true,
      isPremium: true,
      pdfMediaId: true,
    },
  });

  // Read-side gating: PUBLISHED + premium. An unlisted/draft/archived or
  // non-premium report is indistinguishable from "not available".
  if (!report || report.status !== PublishStatus.PUBLISHED || !report.isPremium) {
    return { fieldErrors: { report: "This premium report is not available for download." } };
  }

  const media = await db.media.findUnique({
    where: { id: report.pdfMediaId ?? "" },
    select: {
      id: true,
      kind: true,
      visibility: true,
      objectKey: true,
      originalFilename: true,
    },
  });

  // Premium reports must have a PRIVATE MONTHLY_REPORT PDF object.
  if (
    !media ||
    media.kind !== MediaKind.MONTHLY_REPORT ||
    media.visibility !== MediaVisibility.PRIVATE ||
    !media.objectKey
  ) {
    return { fieldErrors: { report: "This report's PDF is not yet available." } };
  }

  // Durable lead/entitlement record. A re-download by the same email within the
  // dedup window is honoured without writing a duplicate lead row (an honest
  // re-read never inflates the leads table); otherwise every issued URL gets a
  // matching record and the download proceeds only after the row persists.
  const existingLead = await db.reportDownloadLead.findFirst({
    where: {
      reportId: report.id,
      email: { equals: normalizedEmail, mode: "insensitive" },
      createdAt: { gte: new Date(Date.now() - PREMIUM_LEAD_LIMITS.dedupWindowMs) },
    },
    select: { id: true },
  });

  if (!existingLead) {
    let leadId: string;
    try {
      const lead = await db.reportDownloadLead.create({
        data: { reportId: report.id, name, email: normalizedEmail, organisation },
        select: { id: true },
      });
      leadId = lead.id;
    } catch (error) {
      console.error("[reports] failed to record premium download lead", error);
      return { error: "The download could not be started. Please try again." };
    }

    // Attention layer for NEW leads only. A re-download within the dedup
    // window is an honest re-read and must NOT create another notification.
    // Best-effort: never able to fail or re-run the download.
    if (leadId) {
      try {
        await createAdminNotifications({
          type: AdminNotificationType.REPORT_LEAD_CAPTURED,
          entityType: "MonthlyReport",
          entityId: report.id,
          toAdminIds: await activeAdminIdsWithPermission("REPORT_VIEW"),
          payload: {
            type: AdminNotificationType.REPORT_LEAD_CAPTURED,
            reportId: report.id,
            reportTitle: truncateLabel(report.title, 100),
            leadName: truncateLabel(name, 80),
          },
          eventKey: `report-lead:${leadId}`,
        });
      } catch (error) {
        console.error("[reports] lead notification failed", error);
      }
    }
  }

  try {
    const url = await signedObjectUrl(media.objectKey, {
      expiresIn: SIGNED_URL_TTL_SECONDS,
      filename: media.originalFilename || undefined,
    });

    await logAudit({
      action: "REPORT_PDF_DOWNLOADED",
      entityType: "MonthlyReport",
      entityId: report.id,
      ipAddress,
      userAgent,
      metadata: { title: report.title, slug: report.slug, expiresInSeconds: SIGNED_URL_TTL_SECONDS },
    });

    return { ok: true, downloadUrl: url, filename: media.originalFilename ?? undefined };
  } catch (error) {
    console.error("[reports] failed to sign premium PDF URL", error);
    return { error: "The download could not be prepared. Please try again." };
  }
}