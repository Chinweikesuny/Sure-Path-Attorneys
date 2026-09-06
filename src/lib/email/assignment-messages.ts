import type { EmailMessage } from "@/lib/email";
import { adminUrl } from "@/lib/email/links";

/**
 * Enquiry-assignment email template (Phase 19).
 *
 * Pure builder. The message carries the enquiry reference, a safe summary (the
 * submitter name the admin view already shows) and the admin link — never the
 * enquiry message body and never the submitter's contact details.
 */

export type EnquiryAssignmentInput = {
  /** The newly assigned administrator's inbox address. */
  to: string;
  enquiryId: string;
  /** Submitter name — the safe summary the firm's enquiry view already shows. */
  name: string;
  assignedByName: string;
  assignedToName: string;
  assignedAt: Date;
};

export function buildEnquiryAssignmentMessage(
  input: EnquiryAssignmentInput,
): Omit<EmailMessage, "to"> {
  return {
    subject: "Enquiry assigned to you — Sure Path Attorneys",
    text: [
      `Dear ${input.assignedToName},`,
      "",
      `Enquiry ${input.enquiryId} has been assigned to you by ${input.assignedByName}.`,
      "",
      `Summary: from ${input.name}.`,
      `Assigned: ${input.assignedAt.toUTCString()}`,
      "",
      `Open this enquiry: ${adminUrl(`enquiries/${input.enquiryId}`)}`,
    ].join("\n"),
  };
}