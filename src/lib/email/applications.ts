import "server-only";
import { getEmailConfig, isEmailConfigured, sendEmail } from "@/lib/email";
import {
  buildApplicationAcknowledgementMessage,
  buildApplicationFirmMessage,
  type AcknowledgementAttempt,
  type ApplicationNotificationInput,
  type ApplicationNotificationsResult,
  type FirmNotificationAttempt,
} from "@/lib/email/application-messages";

/**
 * Job-application notification orchestration (Phase 19).
 *
 * Runs AFTER the application row (and CV) has been safely persisted. Firm
 * notification and applicant acknowledgement are both best-effort: a failure
 * here must never roll back or corrupt the application, and the applicant-facing
 * response must never claim an email was delivered.
 */

export async function sendApplicationNotifications(
  input: ApplicationNotificationInput,
  locale = "en",
): Promise<ApplicationNotificationsResult> {
  const config = getEmailConfig();

  if (!isEmailConfigured()) {
    console.info("[applications-notify] email provider not configured; no message attempted", {
      applicationId: input.applicationId,
    });
    return { configured: false, firmAttempt: null, acknowledgement: null, allSent: false, anyFailed: false };
  }

  const attempts: { kind: "firm" | "ack"; to: string; ok: boolean; error?: string }[] = [];

  if (config.notifyTo.length > 0) {
    const result = await sendEmail({
      ...buildApplicationFirmMessage(input),
      to: config.notifyTo,
    });
    attempts.push({
      kind: "firm",
      to: config.notifyTo.join(", "),
      ok: result.ok,
      ...(result.ok ? {} : { error: result.error }),
    });
  }

  let acknowledgement: AcknowledgementAttempt = null;
  if (config.ackEnabled && input.applicantEmail) {
    const ackResult = await sendEmail({
      ...buildApplicationAcknowledgementMessage(input, locale),
      to: [input.applicantEmail],
    });
    acknowledgement = {
      to: input.applicantEmail,
      ok: ackResult.ok,
      ...(ackResult.ok ? {} : { error: ackResult.error }),
    };
    attempts.push({
      kind: "ack",
      to: input.applicantEmail,
      ok: ackResult.ok,
      ...(ackResult.ok ? {} : { error: ackResult.error }),
    });
  }

  const allSent = attempts.length > 0 && attempts.every((a) => a.ok);
  const anyFailed = attempts.some((a) => !a.ok);

  // Structured summary WITHOUT the application body or other unnecessary PII.
  console.info("[applications-notify] notification pass complete", {
    applicationId: input.applicationId,
    configured: true,
    allSent,
    anyFailed,
    attempts: attempts.map((a) => ({ kind: a.kind, to: a.to, ok: a.ok, error: a.error })),
  });

  const firmAttempt: FirmNotificationAttempt | null = attempts.find((a) => a.kind === "firm") ?? null;

  return { configured: true, firmAttempt, acknowledgement, allSent, anyFailed };
}