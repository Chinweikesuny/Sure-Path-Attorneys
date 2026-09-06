import type { EmailMessage } from "@/lib/email";
import { siteConfig } from "@/lib/site";
import { adminUrl } from "@/lib/email/links";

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
  return {
    subject: `New job application for ${input.jobTitle}`,
    text: [
      "A new application has been submitted through the Sure Path Attorneys website.",
      "",
      `Position: ${input.jobTitle}`,
      `Applicant: ${input.applicantName}`,
      `Received: ${input.submittedAt.toUTCString()}`,
      "",
      `Review the application: ${adminUrl(`careers/applications/${input.applicationId}`)}`,
    ].join("\n"),
  };
}

/** Applicant acknowledgement (never a guarantee of progress). */
export function buildApplicationAcknowledgementMessage(
  input: ApplicationNotificationInput,
): Omit<EmailMessage, "to"> {
  return {
    subject: `Your application for ${input.jobTitle} — received`,
    text: [
      `Dear ${input.applicantName},`,
      "",
      `Thank you for applying for the position of ${input.jobTitle} at Sure Path Attorneys.`,
      "",
      "We have received your application and will review it carefully. We will be",
      "in touch if we need anything further or wish to progress your application.",
      "",
      "Please note that this is an automated acknowledgement — it is not an",
      "invitation to interview and does not guarantee employment. It also does not",
      "create a lawyer–client relationship.",
      "",
      `For general enquiries, contact ${siteConfig.contact.email}.`,
    ].join("\n"),
  };
}