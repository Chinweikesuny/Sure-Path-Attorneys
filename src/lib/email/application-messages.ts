import type { EmailMessage } from "@/lib/email";
import { siteConfig } from "@/lib/site";
import { adminUrl } from "@/lib/email/links";
import { emailMessages, formatEmail } from "@/lib/i18n/email-messages";

/**
 * Job-application email templates (Phase 19).
 *
 * Pure builders — no transport, no server-only marker — so template safety is
 * unit-testable. The firm notification carries only operational facts (position,
 * applicant name, timestamp, admin link); the applicant acknowledgement never
 * references an internal admin route, a CV or any status information, and makes
 * no promise of an interview.
 */

export type ApplicationNotificationInput = {
  applicationId: string;
  jobTitle: string;
  applicantName: string;
  applicantEmail: string;
  submittedAt: Date;
};

export type FirmNotificationAttempt = {
  to: string;
  ok: boolean;
  error?: string;
};

export type AcknowledgementAttempt = {
  to: string;
  ok: boolean;
  error?: string;
} | null;

export type ApplicationNotificationsResult = {
  configured: boolean;
  firmAttempt: FirmNotificationAttempt | null;
  acknowledgement: AcknowledgementAttempt;
  /** True when a message was attempted for every configured delivery point. */
  allSent: boolean;
  /** True when at least one attempted delivery failed. */
  anyFailed: boolean;
};

/** Firm-facing notification of a new application. */
export function buildApplicationFirmMessage(
  input: ApplicationNotificationInput,
): Omit<EmailMessage, "to"> {
  const m = emailMessages("en").application;
  return {
    subject: formatEmail(m.firmSubject, { jobTitle: input.jobTitle }),
    text: [
      m.firmIntro,
      "",
      formatEmail(m.positionLine, { jobTitle: input.jobTitle }),
      formatEmail(m.applicantLine, { applicantName: input.applicantName }),
      formatEmail(m.receivedLine, { time: input.submittedAt.toUTCString() }),
      "",
      formatEmail(m.reviewLine, {
        adminUrl: adminUrl(`careers/applications/${input.applicationId}`),
      }),
    ].join("\n"),
  };
}

/** Applicant acknowledgement (never a guarantee of progress). */
export function buildApplicationAcknowledgementMessage(
  input: ApplicationNotificationInput,
  locale = "en",
): Omit<EmailMessage, "to"> {
  const m = emailMessages(locale).application;
  return {
    subject: formatEmail(m.ackSubject, { jobTitle: input.jobTitle }),
    text: [
      formatEmail(m.ackDear, { applicantName: input.applicantName }),
      "",
      formatEmail(m.ackIntro, { jobTitle: input.jobTitle }),
      "",
      m.ackBody,
      "",
      m.ackNote,
      "",
      formatEmail(m.ackContact, { contactEmail: siteConfig.contact.email }),
    ].join("\n"),
  };
}