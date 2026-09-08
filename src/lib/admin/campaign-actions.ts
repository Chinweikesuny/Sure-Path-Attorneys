"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import {
  dispatchCampaignRecipient,
  retryCampaignDispatch,
} from "@/lib/email/campaign-dispatch";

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