/**
 * Enquiry notification orchestration.
 *
 * Runs AFTER the enquiry row has been safely persisted. It attempts to
 * (1) notify the firm's configured addresses and (2) optionally acknowledge the
 * submitter. Both are best-effort: a failure here must never roll back or
 * corrupt the enquiry, and the submitter-facing response must never claim an
 * email was delivered.
 *
 * Structured logging records outcomes WITHOUT the enquiry message body or other
 * unnecessary PII (only identifiers, recipients and a generic error).
 */

import "server-only";
import { getEmailConfig, isEmailConfigured, sendEmail, type EmailMessage } from "@/lib/email";
import { emailMessages, formatEmail } from "@/lib/i18n/email-messages";
import type {
  AcknowledgementAttempt,
  EnquiryNotificationResult,
  FirmNotificationAttempt,
} from "@/lib/email";

export type EnquiryNotificationInput = {
  enquiryId: string;
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
  createdAt: Date;
};

function firmSubjectLine(name: string, subject: string | null): string {
  const base = formatEmail(emailMessages("en").enquiry.firmSubject, { name });
  if (subject) return `${base} — ${subject.slice(0, 80)}`;
  return base;
}

function firmNotificationText(input: EnquiryNotificationInput): string {
  const m = emailMessages("en").enquiry;
  const lines = [
    m.firmIntro,
    "",
    formatEmail(m.from, { name: input.name }),
    formatEmail(m.emailLine, { email: input.email }),
    input.phone ? formatEmail(m.phoneLine, { phone: input.phone }) : null,
    input.subject ? formatEmail(m.subjectLine, { subject: input.subject }) : null,
    "",
    m.message,
    input.message,
    "",
    formatEmail(m.loggedAt, { time: input.createdAt.toUTCString() }),
    formatEmail(m.reference, { enquiryId: input.enquiryId }),
    "",
    m.review,
  ];
  return lines.filter((line): line is string => line !== null).join("\n");
}

function acknowledgementText(name: string, locale = "en"): string {
  const m = emailMessages(locale).enquiry;
  return [
    formatEmail(m.ackDear, { name }),
    "",
    m.ackIntro,
    "",
    m.ackNote,
  ].join("\n");
}

/**
 * Attempt firm notification + submitter acknowledgement for a persisted enquiry.
 * Never throws: every transport failure is captured in the returned result.
 * `locale` localizes the submitter-facing acknowledgement (the firm-facing
 * message is always English).
 */
export async function sendEnquiryNotifications(
  input: EnquiryNotificationInput,
  locale = "en",
): Promise<EnquiryNotificationResult> {
  const config = getEmailConfig();

  if (!isEmailConfigured()) {
    console.info("[enquiry-notify] email provider not configured; no message attempted", {
      enquiryId: input.enquiryId,
    });
    return { configured: false, firmAttempts: [], acknowledgement: null, allSent: false, anyFailed: false };
  }

  const firmAttempts: FirmNotificationAttempt[] = [];
  let acknowledgement: AcknowledgementAttempt = null;

  const firmMessage: EmailMessage = {
    to: config.notifyTo,
    subject: firmSubjectLine(input.name, input.subject),
    text: firmNotificationText(input),
  };

  if (firmMessage.to.length > 0) {
    const result = await sendEmail(firmMessage);
    firmAttempts.push({
      to: firmMessage.to.join(", "),
      ok: result.ok,
      ...(result.ok ? {} : { error: result.error }),
    });
  }

  if (config.ackEnabled && input.email) {
    const ackResult = await sendEmail({
      to: [input.email],
      subject: emailMessages(locale).enquiry.ackSubject,
      text: acknowledgementText(input.name, locale),
    });
    acknowledgement = {
      to: input.email,
      ok: ackResult.ok,
      ...(ackResult.ok ? {} : { error: ackResult.error }),
    };
  }

  const attempts = [
    ...firmAttempts.map((a) => ({ kind: "firm" as const, to: a.to, ok: a.ok, error: a.error })),
    ...(acknowledgement ? [{ kind: "ack" as const, to: acknowledgement.to, ok: acknowledgement.ok, error: acknowledgement.error }] : []),
  ];
  const allSent = attempts.length > 0 && attempts.every((a) => a.ok);
  const anyFailed = attempts.some((a) => !a.ok);

  // Structured summary WITHOUT the message body or other unnecessary PII.
  console.info("[enquiry-notify] notification pass complete", {
    enquiryId: input.enquiryId,
    configured: true,
    allSent,
    anyFailed,
    attempts: attempts.map((a) => ({ kind: a.kind, to: a.to, ok: a.ok, error: a.error })),
  });

  return { configured: true, firmAttempts, acknowledgement, allSent, anyFailed };
}