"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import {
  dispatchCampaignRecipient,
  retryCampaignDispatch,
  sendTestCampaignDispatch,
} from "@/lib/email/campaign-dispatch";
import { forceFailSendingCampaign } from "@/lib/email/campaign-engine";
import { buildCampaignPreviewMessage } from "@/lib/email/campaign-render";
import { duplicateCampaignForAdmin } from "@/lib/admin/campaigns";

/**
 * Admin campaign mutations + the send engine (Phase 23).
 *
 * This module owns the request-scoped surface only: permission checks, audit
 * events and revalidation. All send semantics (atomic status transitions, the
 * confirmed-subscriber audience, the recipient ceiling, the production site URL
 * guard, chunked dispatch and outcome finalization) live in the framework-free
 * `campaign-engine.ts`, which is exercised directly by the test suite with a
 * mocked transport.
 *
 *   - `saveCampaign`  → NEWSLETTER_MANAGE (edit the draft).
 *   - `sendCampaign`  → NEWSLETTER_SEND + MANDATORY production site URL guard.
 *   - `retryCampaign` → NEWSLETTER_SEND; retries ONLY `FAILED` recipients,
 *     never re-sends `SENT`, never returns to DRAFT, fresh unsubscribe tokens,
 *     concurrency guard against double-send.
 *
 * Lifecycle (exact): DRAFT → SENDING → SENT (≥1 provider-accepted) and
 * DRAFT → SENDING → FAILED (zero provider-accepted). A campaign is never
 * deleted. There is no webhook-based delivery tracking.
 */

export type CampaignFormState = {
  ok?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: { title?: string; subject?: string; bodyMarkdown?: string };
};

/** Result of the admin email-preview render (Phase 24). */
export type CampaignPreviewState = {
  ok?: boolean;
  error?: string;
  subject?: string;
  html?: string;
  text?: string;
};

type CampaignInput = {
  id?: string;
  title: string;
  subject: string;
  bodyMarkdown: string;
};

function parseCampaignInput(formData: FormData): CampaignInput {
  return {
    id: (formData.get("id")?.toString() ?? "").trim() || undefined,
    title: (formData.get("title")?.toString() ?? "").trim(),
    subject: (formData.get("subject")?.toString() ?? "").trim(),
    bodyMarkdown: (formData.get("bodyMarkdown")?.toString() ?? "").trim(),
  };
}

function validateCampaign(input: CampaignInput): CampaignFormState["fieldErrors"] | null {
  const errors: NonNullable<CampaignFormState["fieldErrors"]> = {};
  if (!input.title) errors.title = "Title is required.";
  if (input.title.length > 120) errors.title = "Title must be 120 characters or fewer.";
  if (!input.subject) errors.subject = "Subject is required.";
  if (input.subject.length > 200) errors.subject = "Subject must be 200 characters or fewer.";
  if (!input.bodyMarkdown) errors.bodyMarkdown = "Body is required.";
  return Object.keys(errors).length ? errors : null;
}

/** Create or update a campaign draft (NEWSLETTER_MANAGE). Returns the id. */
export async function saveCampaign(
  _prev: CampaignFormState,
  formData: FormData,
): Promise<CampaignFormState & { id?: string }> {
  const current = await assertPermission("NEWSLETTER_MANAGE");
  if (!current) return { error: "You are not authorised to manage newsletter campaigns." };

  const input = parseCampaignInput(formData);
  const fieldErrors = validateCampaign(input);
  if (fieldErrors) return { fieldErrors };

  const { ipAddress, userAgent } = describeRequest(await headers());

  try {
    if (input.id) {
      const existing = await db.campaign.findUnique({
        where: { id: input.id },
        select: { status: true },
      });
      if (!existing) return { error: "This campaign no longer exists." };
      if (existing.status !== "DRAFT") {
        return { error: "Only draft campaigns can be edited. This campaign has already been sent." };
      }
      await db.campaign.update({
        where: { id: input.id },
        data: {
          title: input.title,
          subject: input.subject,
          bodyMarkdown: input.bodyMarkdown,
        },
        select: { id: true },
      });
      await logAudit({
        actorId: current.admin.id,
        action: "CAMPAIGN_UPDATED",
        entityType: "Campaign",
        entityId: input.id,
        ipAddress,
        userAgent,
      });
      revalidatePath("/admin/newsletter/campaigns");
      return { ok: true, id: input.id };
    }

    const created = await db.campaign.create({
      data: {
        title: input.title,
        subject: input.subject,
        bodyMarkdown: input.bodyMarkdown,
        status: "DRAFT",
        createdById: current.admin.id,
      },
      select: { id: true },
    });
    await logAudit({
      actorId: current.admin.id,
      action: "CAMPAIGN_CREATED",
      entityType: "Campaign",
      entityId: created.id,
      ipAddress,
      userAgent,
      metadata: { title: input.title },
    });
    revalidatePath("/admin/newsletter/campaigns");
    return { ok: true, id: created.id };
  } catch (error) {
    console.error("[campaign] save failed", error);
    return { error: "The campaign could not be saved. Please try again." };
  }
}

/** Send a DRAFT campaign to every confirmed subscriber (NEWSLETTER_SEND). */
export async function sendCampaign(
  _prev: CampaignFormState,
  formData: FormData,
): Promise<CampaignFormState> {
  const current = await assertPermission("NEWSLETTER_SEND");
  if (!current) return { error: "You are not authorised to send newsletter campaigns." };

  const id = (formData.get("id")?.toString() ?? "").trim();
  if (!id) return { error: "Missing campaign id." };

  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
  const campaign = await db.campaign.findUnique({
    where: { id },
    select: { id: true, title: true },
  });
  if (!campaign) return { error: "This campaign no longer exists." };

  const outcome = await dispatchCampaignRecipient({ campaignId: id, baseUrl });

  const { ipAddress, userAgent } = describeRequest(await headers());
  if (!outcome.ok) {
    return { error: outcome.error };
  }

  await logAudit({
    actorId: current.admin.id,
    action: "CAMPAIGN_SENT",
    entityType: "Campaign",
    entityId: id,
    ipAddress,
    userAgent,
    metadata: {
      title: campaign.title,
      recipientCount: outcome.recipientCount,
      successCount: outcome.successCount,
      failureCount: outcome.failureCount,
    },
  });
  revalidatePath("/admin/newsletter/campaigns");
  revalidatePath(`/admin/newsletter/campaigns/${id}`);
  return { ok: true, message: "Campaign dispatched." };
}

/** Retry only the FAILED recipients of a SENT/FAILED campaign (NEWSLETTER_SEND). */
export async function retryCampaign(
  _prev: CampaignFormState,
  formData: FormData,
): Promise<CampaignFormState> {
  const current = await assertPermission("NEWSLETTER_SEND");
  if (!current) return { error: "You are not authorised to retry newsletter campaigns." };

  const id = (formData.get("id")?.toString() ?? "").trim();
  if (!id) return { error: "Missing campaign id." };

  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
  const campaign = await db.campaign.findUnique({
    where: { id },
    select: { id: true, title: true },
  });
  if (!campaign) return { error: "This campaign no longer exists." };

  const outcome = await retryCampaignDispatch({ campaignId: id, baseUrl });

  const { ipAddress, userAgent } = describeRequest(await headers());
  if (!outcome.ok) {
    return { error: outcome.error };
  }

  await logAudit({
    actorId: current.admin.id,
    action: "CAMPAIGN_SENT",
    entityType: "Campaign",
    entityId: id,
    ipAddress,
    userAgent,
    metadata: {
      title: campaign.title,
      recipientCount: outcome.recipientCount,
      successCount: outcome.successCount,
      failureCount: outcome.failureCount,
    },
  });
  revalidatePath("/admin/newsletter/campaigns");
  revalidatePath(`/admin/newsletter/campaigns/${id}`);
  return { ok: true, message: "Retry dispatched." };
}

/** Send a single test email of a DRAFT campaign (NEWSLETTER_SEND). */
export async function sendTestCampaign(
  _prev: CampaignFormState,
  formData: FormData,
): Promise<CampaignFormState> {
  const current = await assertPermission("NEWSLETTER_SEND");
  if (!current) return { error: "You are not authorised to send test emails." };

  const id = (formData.get("id")?.toString() ?? "").trim();
  const to = (formData.get("to")?.toString() ?? "").trim();
  if (!id) return { error: "Missing campaign id." };

  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
  const campaign = await db.campaign.findUnique({
    where: { id },
    select: { id: true, title: true, subject: true, bodyMarkdown: true, status: true },
  });
  if (!campaign) return { error: "This campaign no longer exists." };
  if (campaign.status !== "DRAFT") {
    return { error: "Only draft campaigns can be test-sent. A sent or failed campaign keeps its final content." };
  }

  const outcome = await sendTestCampaignDispatch({
    to,
    subject: campaign.subject,
    bodyMarkdown: campaign.bodyMarkdown,
    baseUrl,
  });

  const { ipAddress, userAgent } = describeRequest(await headers());
  if (!outcome.ok) return { error: outcome.error };

  await logAudit({
    actorId: current.admin.id,
    action: "CAMPAIGN_TEST_SENT",
    entityType: "Campaign",
    entityId: id,
    ipAddress,
    userAgent,
    metadata: { title: campaign.title },
  });
  return { ok: true, message: `Test email sent to ${to}.` };
}

/**
 * Manually recover a campaign stuck in SENDING (NEWSLETTER_SEND). Idempotent:
 * if the campaign already settled, no change is made and a clear message is
 * returned instead of an error.
 */
export async function forceFailStuckSending(campaignId: string): Promise<CampaignFormState> {
  const current = await assertPermission("NEWSLETTER_SEND");
  if (!current) return { error: "You are not authorised to recover newsletter sends." };

  const campaign = await db.campaign.findUnique({
    where: { id: campaignId },
    select: { id: true, title: true, status: true },
  });
  if (!campaign) return { error: "This campaign no longer exists." };
  if (campaign.status !== "SENDING") {
    return { error: "This campaign is not currently sending, so it cannot be marked failed." };
  }

  const changed = await forceFailSendingCampaign(campaignId);

  const { ipAddress, userAgent } = describeRequest(await headers());
  if (!changed) {
    return {
      error: "This campaign is no longer sending (it may have just settled). No change was made.",
    };
  }

  await logAudit({
    actorId: current.admin.id,
    action: "CAMPAIGN_FORCE_FAILED",
    entityType: "Campaign",
    entityId: campaignId,
    ipAddress,
    userAgent,
    metadata: { title: campaign.title },
  });
  revalidatePath("/admin/newsletter/campaigns");
  revalidatePath(`/admin/newsletter/campaigns/${campaignId}`);
  return { ok: true, message: "The stuck campaign was marked Failed and can now be retried." };
}

/** Clone a campaign as a new DRAFT (NEWSLETTER_MANAGE). Returns the new id. */
export async function duplicateCampaign(
  campaignId: string,
): Promise<CampaignFormState & { id?: string }> {
  const current = await assertPermission("NEWSLETTER_MANAGE");
  if (!current) return { error: "You are not authorised to duplicate campaigns." };

  const created = await duplicateCampaignForAdmin(campaignId, current.admin.id);

  const { ipAddress, userAgent } = describeRequest(await headers());
  if (!created.ok) return { error: created.error };

  await logAudit({
    actorId: current.admin.id,
    action: "CAMPAIGN_DUPLICATED",
    entityType: "Campaign",
    entityId: created.id,
    ipAddress,
    userAgent,
    metadata: { title: created.title, sourceCampaignId: campaignId },
  });
  revalidatePath("/admin/newsletter/campaigns");
  return { ok: true, id: created.id, message: "Draft duplicated." };
}

/**
 * Render a campaign message for the admin preview surface (NEWSLETTER_MANAGE).
 * Callable directly from a client component with the current editor state so
 * unsaved edits can be previewed — no form action required.
 */
export async function renderCampaignEmailPreview(
  subject: string,
  bodyMarkdown: string,
): Promise<CampaignPreviewState> {
  const current = await assertPermission("NEWSLETTER_MANAGE");
  if (!current) return { error: "You are not authorised to preview campaign emails." };

  const baseUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/\/+$/, "");
  const message = await buildCampaignPreviewMessage(bodyMarkdown, subject, baseUrl);
  return { ok: true, subject: message.subject, html: message.html, text: message.text };
}