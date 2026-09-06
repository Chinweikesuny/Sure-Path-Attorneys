import "server-only";
import { isEmailConfigured, sendEmail } from "@/lib/email";
import type { EmailSendResult } from "@/lib/email";
import {
  buildEnquiryAssignmentMessage,
  type EnquiryAssignmentInput,
} from "@/lib/email/assignment-messages";

/**
 * Enquiry-assignment email (Phase 19). Sent to the newly assigned administrator
 * ONLY — never to a list. Best-effort like every other send in the app: a
 * failure must not fail the assignment, and the result is reported honestly.
 */
export async function sendEnquiryAssignmentEmail(
  input: EnquiryAssignmentInput,
): Promise<EmailSendResult> {
  if (!isEmailConfigured()) {
    console.info("[assignment-notify] email provider not configured; no message attempted", {
      enquiryId: input.enquiryId,
    });
    return { ok: false, error: "email not configured" };
  }
  return sendEmail({ ...buildEnquiryAssignmentMessage(input), to: [input.to] });
}