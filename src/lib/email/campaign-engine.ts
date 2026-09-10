/**
 * Campaign send engine (Phase 23).
 *
 * Framework-free by design (no `server-only`, no Next imports) so the node test
 * suite can exercise the full lifecycle — atomic transitions, recipient
 * ceiling, snapshotting, chunked dispatch and outcome finalization — with an
 * injected transport. Production wires the real `sendEmail` (see
 * `campaign-dispatch.ts`); tests inject a mock. This mirrors the house
 * convention (e.g. `env/validate.ts`): testable logic stays framework-free.
 *
 * Semantics (exact):
 *   - Fresh send: DRAFT → SENDING → SENT (≥1 provider-accepted) | FAILED
 *     (zero accepted). Atomic `UPDATE ... WHERE status='DRAFT'` claim prevents
 *     concurrent double-sends. Zero eligible confirmed subscribers is a hard
 *     error — never a successful send of zero.
 *   - Retry:   SENT/FAILED → SENDING → SENT | FAILED. Retries ONLY
 *     `CampaignRecipient.status = FAILED`; `SENT` recipients are never
 *     re-sent; the campaign never returns to DRAFT; each retried recipient gets
 *     a FRESH unsubscribe token. A concurrency guard prevents two retries from
 *     overlapping.
 *   - Outcome counters are provider-accepted aggregates only; there is no
 *     webhook-based delivery tracking.
 */

import { db } from "@/lib/db";
import {
  UNSUBSCRIBE_TOKEN_TTL_MS,
  generateNewsletterToken,
  hashNewsletterToken,
  newsletterTokenExpiry,
} from "@/lib/newsletter/tokens";
import {
  buildCampaignMessage,
  renderCampaignBody,
  type RenderedCampaign,
} from "@/lib/email/campaign-render";
import {
  CAMPAIGN_CHUNK_SIZE,
  CAMPAIGN_RECIPIENT_CEILING,
} from "@/lib/email/campaign-constants";

export {
  CAMPAIGN_CHUNK_SIZE,
  CAMPAIGN_RECIPIENT_CEILING,
} from "@/lib/email/campaign-constants";

/** Framework-free transport contract (structural; mirrors `EmailSendResult`). */
export type CampaignTransport = (
  message: { to: string[]; subject: string; text: string; html?: string },
) => Promise<
  | { ok: true; provider: string; messageId: string | null }
  | { ok: false; error: string }
>;

type CampaignTransportInput = Parameters<CampaignTransport>[0];

export type CampaignOutcome =
  | {
      ok: true;
      successCount: number;
      failureCount: number;
      recipientCount: number;
      /** Final settled status: SENT (≥1 accepted) or FAILED (zero accepted). */
      status: "SENT" | "FAILED";
    }
  | { ok: false; error: string };

/**
 * The production site URL guard. A send MUST reject when the resolved public
 * site URL is missing/invalid or is still a placeholder (`surepathattorneys.example`,
 * a `.example` domain, or a localhost origin) because the tokenized unsubscribe
 * links in the emails point at that origin. An explicit `siteUrl` (the resolved
 * `baseUrl` passed to the engine) wins; otherwise falls back to
 * `NEXT_PUBLIC_SITE_URL`. Pure + framework-free for tests.
 */
const PLACEHOLDER_SITE_URL_PATTERN = /surepathattorneys\.example/i;
const LOCAL_ORIGIN_PATTERN = /^https?:\/\/(localhost|127\.0\.0\.1|\[\:\:1\])/;
const EXAMPLE_ORIGIN_PATTERN = /\.example(?::\d+)?$/;

export function productionSiteUrlError(siteUrl?: string): string | null {
  const raw = (siteUrl ?? process.env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  if (!raw) return "The public site URL is not configured.";
  if (PLACEHOLDER_SITE_URL_PATTERN.test(raw)) {
    return "The public site URL is still the example placeholder (surepathattorneys.example). Set NEXT_PUBLIC_SITE_URL to the firm's real domain before sending.";
  }
  if (LOCAL_ORIGIN_PATTERN.test(raw)) {
    return "The public site URL cannot be a local (localhost) origin when sending.";
  }
  if (EXAMPLE_ORIGIN_PATTERN.test(raw)) {
    return "The public site URL is still a placeholder '.example' domain. Set NEXT_PUBLIC_SITE_URL to the firm's real domain before sending.";
  }
  try {
    const url = new URL(raw);
    if (!/^https?:$/.test(url.protocol)) {
      return "The public site URL must use http(s).";
    }
  } catch {
    return "The public site URL is not a valid URL.";
  }
  return null;
}

/**
 * Per-campaign unsubscribe token invalidation now lives in the shared,
 * framework-free `@/lib/newsletter/unsubscribe` module (used by the public
 * opt-out, the admin opt-out and the DB-backed test suite).
 */

type RecipientRow = {
  id: string;
  subscriberId: string;
  email: string;
};

/** Upper bound for the persisted per-recipient failure reason. */
const MAX_RECIPIENT_ERROR_LENGTH = 500;

/** Trim + bound a transport failure reason so the row never stores unbounded text. */
function boundError(error: string | undefined): string | null {
  const trimmed = (error ?? "").trim();
  if (!trimmed) return null;
  return trimmed.length > MAX_RECIPIENT_ERROR_LENGTH
    ? trimmed.slice(0, MAX_RECIPIENT_ERROR_LENGTH)
    : trimmed;
}

export type DispatchContext = {
  subject: string;
  /** Public origin used to build absolute unsubscribe links. */
  baseUrl: string;
  rendered: RenderedCampaign;
};

/**
 * Dispatch result for a single recipient: whether the provider accepted the
 * message plus the provider message id (when reported) and a bounded failure
 * reason (when not).
 */
type DispatchResult = {
  accepted: boolean;
  messageId: string | null;
  error: string | null;
};

/**
 * Mint a fresh, expiring unsubscribe token per recipient; persist ONLY its
 * SHA-256 hash; build the sanitized message; dispatch via the injected
 * transport. Never throws.
 */
async function dispatchRecipient(
  ctx: DispatchContext,
  recipient: RecipientRow,
  transport: CampaignTransport,
): Promise<DispatchResult> {
  const plaintextToken = generateNewsletterToken();
  await db.campaignRecipient.update({
    where: { id: recipient.id },
    data: {
      unsubscribeTokenHash: hashNewsletterToken(plaintextToken),
      unsubscribeTokenExpiresAt: newsletterTokenExpiry(UNSUBSCRIBE_TOKEN_TTL_MS),
    },
    select: { id: true },
  });

  const unsubscribeUrl = `${ctx.baseUrl}/newsletter/unsubscribe?token=${encodeURIComponent(
    plaintextToken,
  )}`;
  const message = buildCampaignMessage(ctx.rendered, ctx.subject, unsubscribeUrl);
  const input: CampaignTransportInput = { to: [recipient.email], subject: message.subject, text: message.text, html: message.html };

  const outcome = await transport(input);
  if (outcome.ok) return { accepted: true, messageId: outcome.messageId, error: null };
  return { accepted: false, messageId: null, error: boundError(outcome.error) };
}

/** Chunked dispatch + per-recipient status writes. */
async function runChunks(
  ctx: DispatchContext,
  recipients: RecipientRow[],
  transport: CampaignTransport,
): Promise<{ accepted: number; rejected: number }> {
  let accepted = 0;
  let rejected = 0;
  for (let i = 0; i < recipients.length; i += CAMPAIGN_CHUNK_SIZE) {
    const chunk = recipients.slice(i, i + CAMPAIGN_CHUNK_SIZE);
    await Promise.all(
      chunk.map(async (recipient) => {
        const result = await dispatchRecipient(ctx, recipient, transport);
        if (result.accepted) {
          accepted += 1;
          await db.campaignRecipient.update({
            where: { id: recipient.id },
            data: {
              status: "SENT",
              acceptedAt: new Date(),
              error: null,
              providerMessageId: result.messageId,
            },
            select: { id: true },
          });
        } else {
          rejected += 1;
          await db.campaignRecipient.update({
            where: { id: recipient.id },
            data: {
              status: "FAILED",
              acceptedAt: null,
              error: result.error,
              providerMessageId: null,
            },
            select: { id: true },
          });
        }
      }),
    );
  }
  return { accepted, rejected };
}

/** Settle aggregate counters + terminal status from the DB truth. */
async function finalizeCampaign(campaignId: string): Promise<{
  successCount: number;
  failureCount: number;
  recipientCount: number;
  status: "SENT" | "FAILED";
}> {
  const [successCount, failureCount, recipientCount] = await Promise.all([
    db.campaignRecipient.count({ where: { campaignId, status: "SENT" } }),
    db.campaignRecipient.count({ where: { campaignId, status: "FAILED" } }),
    db.campaignRecipient.count({ where: { campaignId } }),
  ]);
  const status: "SENT" | "FAILED" = successCount >= 1 ? "SENT" : "FAILED";
  await db.campaign.update({
    where: { id: campaignId },
    data: { status, successCount, failureCount, recipientCount, sentAt: new Date() },
    select: { id: true },
  });
  return { successCount, failureCount, recipientCount, status };
}

export type SendRequest = {
  campaignId: string;
  baseUrl: string;
  transport: CampaignTransport;
};

/**
 * Fresh send of a DRAFT campaign to every confirmed (SUBSCRIBED) subscriber.
 * Atomic DRAFT → SENDING claim (zero rows updated → concurrent send in flight).
 * Zero eligible or exceeding the ceiling are explicit errors.
 */
export async function sendCampaignRequest({
  campaignId,
  baseUrl,
  transport,
}: SendRequest): Promise<CampaignOutcome> {
  const siteUrlError = productionSiteUrlError(baseUrl);
  if (siteUrlError) return { ok: false, error: siteUrlError };
  const campaign = await db.campaign.findUnique({
    where: { id: campaignId },
    select: { id: true, subject: true, bodyMarkdown: true, status: true },
  });
  if (!campaign) return { ok: false, error: "This campaign no longer exists." };
  if (campaign.status !== "DRAFT") return { ok: false, error: "Only draft campaigns can be sent." };

  const eligible = await db.subscriber.findMany({
    where: { status: "SUBSCRIBED" },
    select: { id: true, email: true },
    orderBy: { createdAt: "asc" },
  });
  if (eligible.length === 0) {
    return {
      ok: false,
      error: "There are no confirmed subscribers to send to. A newsletter cannot be sent to zero recipients.",
    };
  }
  if (eligible.length > CAMPAIGN_RECIPIENT_CEILING) {
    return {
      ok: false,
      error: `This campaign has ${eligible.length} confirmed subscribers, which exceeds the send ceiling of ${CAMPAIGN_RECIPIENT_CEILING}. Segment your list before sending.`,
    };
  }

  const claimed = await db.campaign.updateMany({
    where: { id: campaignId, status: "DRAFT" },
    data: { status: "SENDING" },
  });
  if (claimed.count === 0) return { ok: false, error: "This campaign is already being sent." };

  try {
    await db.campaignRecipient.createMany({
      data: eligible.map((s) => ({
        campaignId,
        subscriberId: s.id,
        email: s.email.trim().toLowerCase(),
        status: "PENDING",
      })),
    });
    const recipients = await db.campaignRecipient.findMany({
      where: { campaignId, status: "PENDING" },
      select: { id: true, subscriberId: true, email: true },
    });
    const rendered = await renderCampaignBody(campaign.bodyMarkdown);
    const ctx = { subject: campaign.subject, baseUrl, rendered };
    await runChunks(ctx, recipients, transport);
    const finalized = await finalizeCampaign(campaignId);
    return { ok: true, ...finalized };
  } catch (error) {
    console.error("[campaign] send failed at engine level", error);
    await db.campaign.update({
      where: { id: campaignId },
      data: { status: "FAILED" },
      select: { id: true },
    });
    return { ok: false, error: "The campaign send could not be completed. Please try again." };
  }
}

/**
 * Retry ONLY the FAILED recipients of a SENT/FAILED campaign. Never re-sends
 * SENT recipients, never returns the campaign to DRAFT; each retried recipient
 * gets a fresh unsubscribe token (replacing the failed one).
 */
export async function retryCampaignRequest({
  campaignId,
  baseUrl,
  transport,
}: SendRequest): Promise<CampaignOutcome> {
  const siteUrlError = productionSiteUrlError(baseUrl);
  if (siteUrlError) return { ok: false, error: siteUrlError };
  const campaign = await db.campaign.findUnique({
    where: { id: campaignId },
    select: { id: true, subject: true, bodyMarkdown: true, status: true },
  });
  if (!campaign) return { ok: false, error: "This campaign no longer exists." };
  if (campaign.status !== "SENT" && campaign.status !== "FAILED") {
    return { ok: false, error: "Only sent or failed campaigns can be retried." };
  }

  const failedCount = await db.campaignRecipient.count({
    where: { campaignId, status: "FAILED" },
  });
  if (failedCount === 0) return { ok: false, error: "There are no failed recipients to retry." };

  // Concurrency guard: only one retry may run at a time.
  const claimed = await db.campaign.updateMany({
    where: { id: campaignId, status: { in: ["SENT", "FAILED"] } },
    data: { status: "SENDING" },
  });
  if (claimed.count === 0) return { ok: false, error: "A retry for this campaign is already in progress." };

  try {
    const recipients = await db.campaignRecipient.findMany({
      where: { campaignId, status: "FAILED" },
      select: { id: true, subscriberId: true, email: true },
    });
    const rendered = await renderCampaignBody(campaign.bodyMarkdown);
    const ctx = { subject: campaign.subject, baseUrl, rendered };
    await runChunks(ctx, recipients, transport);
    const finalized = await finalizeCampaign(campaignId);
    return { ok: true, ...finalized };
  } catch (error) {
    console.error("[campaign] retry failed at engine level", error);
    // Same basic recovery as the fresh-send path: a caught exception after the
    // atomic claim would otherwise leave the campaign permanently stuck in
    // SENDING (unretryable). Transitioning to FAILED keeps the campaign
    // recoverable via a later retry. Deliberately guarded by `status: SENDING`
    // so a campaign whose claim never succeeded is never marked FAILED, and
    // already-recorded SENT/FAILED recipient outcomes are preserved.
    await db.campaign.updateMany({
      where: { id: campaignId, status: "SENDING" },
      data: { status: "FAILED" },
    });
    return { ok: false, error: "The retry could not be completed. Please try again." };
  }
}

/**
 * Manual recovery (Phase 24): force a stuck SENDING campaign back to FAILED so
 * it can be retried. The `status: "SENDING"` guard in the same UPDATE means a
 * campaign that already settled (or never entered SENDING) is left untouched
 * and the function reports `false` — an idempotent no-op rather than an error.
 */
export async function forceFailSendingCampaign(campaignId: string): Promise<boolean> {
  const claimed = await db.campaign.updateMany({
    where: { id: campaignId, status: "SENDING" },
    data: { status: "FAILED" },
  });
  return claimed.count === 1;
}

export type TestSendRequest = {
  to: string;
  subject: string;
  bodyMarkdown: string;
  baseUrl: string;
  transport: CampaignTransport;
};

export type TestSendOutcome =
  | { ok: true; provider: string; messageId: string | null }
  | { ok: false; error: string };

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_TEST_EMAIL_LENGTH = 254;
const TEST_SEND_SUBJECT_PREFIX = "[TEST]";
const TEST_SEND_UNSUBSCRIBE_TOKEN = "test-send";

/**
 * Send a single test email (Phase 24). Framework-free: validates the recipient
 * address and draft content, enforces the production site URL guard, renders
 * the canonical campaign message and dispatches via the injected transport
 * WITHOUT touching the database — no campaign, recipient or token rows are
 * written and no unsubscribe token is minted (the link carries the literal
 * `test-send` token placeholder so a test mail can never be acted on). The
 * subject is prefixed `[TEST]` so test mails are unmistakable in an inbox.
 */
export async function sendTestCampaignRequest({
  to,
  subject,
  bodyMarkdown,
  baseUrl,
  transport,
}: TestSendRequest): Promise<TestSendOutcome> {
  const siteUrlError = productionSiteUrlError(baseUrl);
  if (siteUrlError) return { ok: false, error: siteUrlError };

  const recipient = to.trim();
  if (!recipient) return { ok: false, error: "A recipient address is required for the test email." };
  if (recipient.length > MAX_TEST_EMAIL_LENGTH || !EMAIL_PATTERN.test(recipient)) {
    return { ok: false, error: "The recipient address is not valid." };
  }

  const subjectLine = subject.trim();
  if (!subjectLine) return { ok: false, error: "A subject is required for the test email." };
  if (subjectLine.length > 200) {
    return { ok: false, error: "The subject must be 200 characters or fewer." };
  }

  const body = bodyMarkdown.trim();
  if (!body) return { ok: false, error: "A body is required for the test email." };

  const prefixedSubject = subjectLine.startsWith(TEST_SEND_SUBJECT_PREFIX)
    ? subjectLine
    : `${TEST_SEND_SUBJECT_PREFIX} ${subjectLine}`;

  const rendered = await renderCampaignBody(body);
  const unsubscribeUrl = `${baseUrl}/newsletter/unsubscribe?token=${TEST_SEND_UNSUBSCRIBE_TOKEN}`;
  const message = buildCampaignMessage(rendered, prefixedSubject, unsubscribeUrl);

  const outcome = await transport({
    to: [recipient],
    subject: message.subject,
    text: message.text,
    html: message.html,
  });
  if (outcome.ok) return { ok: true, provider: outcome.provider, messageId: outcome.messageId };
  return { ok: false, error: outcome.error || "The test email could not be sent." };
}