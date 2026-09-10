import "server-only";

import { sendEmail } from "@/lib/email";
import {
  CAMPAIGN_RECIPIENT_CEILING,
  CAMPAIGN_CHUNK_SIZE,
  sendCampaignRequest,
  retryCampaignRequest,
  sendTestCampaignRequest,
  type CampaignOutcome,
  type CampaignTransport,
  type SendRequest,
  type TestSendOutcome,
} from "@/lib/email/campaign-engine";
import { renderCampaignBody } from "@/lib/email/campaign-render";

/**
 * Campaign dispatch — server-side wiring (Phase 23).
 *
 * Thin composition layer between the framework-free send engine and the real
 * email transport. It injects the production `sendEmail` transport into the
 * engine and re-exports the engine's constants for the admin UI. All send
 * semantics live in `campaign-engine.ts` (tested with a mocked transport); this
 * module never does more than wire them together for the server.
 */

export {
  CAMPAIGN_RECIPIENT_CEILING,
  CAMPAIGN_CHUNK_SIZE,
  type CampaignOutcome,
  type CampaignTransport,
  type SendRequest,
};

const productionTransport: CampaignTransport = (message) =>
  sendEmail({
    to: message.to,
    subject: message.subject,
    text: message.text,
    ...(message.html ? { html: message.html } : {}),
  });

function requestWithProductionTransport(
  options: Omit<SendRequest, "transport">,
): SendRequest {
  return { ...options, transport: productionTransport };
}

/** Fresh-engine entry point wired to the real transport. */
export async function dispatchCampaignRecipient(
  options: Omit<SendRequest, "transport"> & { campaignId: string; baseUrl: string },
): Promise<CampaignOutcome> {
  return sendCampaignRequest(requestWithProductionTransport(options));
}

/** Retry-engine entry point wired to the real transport. */
export async function retryCampaignDispatch(
  options: Omit<SendRequest, "transport"> & { campaignId: string; baseUrl: string },
): Promise<CampaignOutcome> {
  return retryCampaignRequest(requestWithProductionTransport(options));
}

/** Render the campaign body once (pure; reused by the detail page + engine). */
export function renderCampaignForDispatch(markdown: string) {
  return renderCampaignBody(markdown);
}

/** Test-email entry point wired to the real transport (Phase 24). */
export async function sendTestCampaignDispatch(options: {
  to: string;
  subject: string;
  bodyMarkdown: string;
  baseUrl: string;
}): Promise<TestSendOutcome> {
  return sendTestCampaignRequest({ ...options, transport: productionTransport });
}