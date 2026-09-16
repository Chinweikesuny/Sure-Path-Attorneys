import "server-only";
import { siteConfig } from "@/lib/site";
import { sendEmail, type EmailMessage, type EmailSendResult } from "@/lib/email";
import { CONFIRM_TOKEN_TTL_MS } from "@/lib/newsletter/tokens";
import { emailMessages, formatEmail } from "@/lib/i18n/email-messages";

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
export function confirmationValidityLabel(locale = "en"): string {
  const count = String(Math.round(CONFIRM_TOKEN_TTL_MS / (1000 * 60 * 60 * 24)));
  return formatEmail(emailMessages(locale).newsletterConfirmation.validity, { count });
}

/**
 * The double opt-in email. Contains the single-use confirmation link and, so
 * that a confirmed subscriber can always leave, the tokenized unsubscribe link.
 */
export function buildSubscriptionConfirmationMessage(
  { siteName, confirmUrl, unsubscribeUrl }: SubscriptionConfirmationEmailInput,
  locale = "en",
): Omit<EmailMessage, "to"> {
  const m = emailMessages(locale).newsletterConfirmation;
  const line = [
    formatEmail(m.receiving, { siteName }),
    m.didNotRequest,
    "",
    m.confirmLabel,
    confirmUrl,
    "",
    m.linkHint,
    formatEmail(m.expiresHint, { expires: confirmationValidityLabel(locale) }),
    "",
    m.unsubscribeLabel,
    unsubscribeUrl,
    "",
    formatEmail(m.questions, { brand: BRAND }),
  ].join("\n");

  return {
    subject: formatEmail(m.subject, { siteName }),
    text: line,
  };
}

/** Dispatch the subscription confirmation email for a pending subscriber. */
export async function sendSubscriptionConfirmationEmail(
  to: string,
  input: SubscriptionConfirmationEmailInput,
  locale = "en",
): Promise<EmailSendResult> {
  return sendEmail({
    ...buildSubscriptionConfirmationMessage(input, locale),
    to: [to],
  });
}