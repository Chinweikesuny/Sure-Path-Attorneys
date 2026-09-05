import "server-only";
import { siteConfig } from "@/lib/site";
import { sendEmail, type EmailMessage, type EmailSendResult } from "@/lib/email";
import { CONFIRM_TOKEN_TTL_MS } from "@/lib/newsletter/tokens";

/**
 * Newsletter email builders + sender (Phase 15).
 *
 * Uses the shared `sendEmail` transport exactly like the enquiry notifications:
 * a send never throws, a non-`ok` result never claims delivery, and nothing
 * here ever logs tokens or provider configuration.
 */

const BRAND = "Sure Path Attorneys";

/** The public origin used to build absolute confirmation/unsubscribe URLs. */
export function newsletterBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || siteConfig.url).replace(/\/+$/, "");
}

export type SubscriptionConfirmationEmailInput = {
  siteName: string;
  confirmUrl: string;
  unsubscribeUrl: string;
};

/** Human label for the confirmation-link validity window. */
export function confirmationValidityLabel(): string {
  return `${Math.round(CONFIRM_TOKEN_TTL_MS / (1000 * 60 * 60 * 24))} days`;
}

/**
 * The double opt-in email. Contains the single-use confirmation link and, so
 * that a confirmed subscriber can always leave, the tokenized unsubscribe link.
 */
export function buildSubscriptionConfirmationMessage({
  siteName,
  confirmUrl,
  unsubscribeUrl,
}: SubscriptionConfirmationEmailInput): Omit<EmailMessage, "to"> {
  const line = [
    `Receiving this email because you asked to subscribe to the ${siteName} newsletter.`,
    "If you did not request this, you can safely ignore this email — nothing",
    "will be sent to you without the confirmation below.",
    "",
    "Confirm your subscription:",
    confirmUrl,
    "",
    `If the link above does not work, copy and paste it into your browser.`,
    `It expires ${confirmationValidityLabel()} after you requested it.`,
    "",
    "You can unsubscribe at any time:",
    unsubscribeUrl,
    "",
    `Questions? Contact ${BRAND} by replying to this email.`,
  ].join("\n");

  return {
    subject: `Confirm your ${siteName} newsletter subscription`,
    text: line,
  };
}

/** Dispatch the subscription confirmation email for a pending subscriber. */
export async function sendSubscriptionConfirmationEmail(
  to: string,
  input: SubscriptionConfirmationEmailInput,
): Promise<EmailSendResult> {
  return sendEmail({
    ...buildSubscriptionConfirmationMessage(input),
    to: [to],
  });
}