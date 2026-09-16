/**
 * Client-safe status label maps for the analytics dashboard.
 *
 * The authoritative contracts live in `src/lib/admin/*` (which increasingly
 * carry a `server-only` boundary). This module intentionally mirrors just the
 * human labels — nothing DB, nothing server-only — so the dashboard can render
 * statuses without leaking imports into client bundles.
 */

export const ENQUIRY_STATUS_LABELS: Record<string, string> = {
  NEW: "New",
  IN_REVIEW: "In review",
  RESPONDED: "Responded",
  CLOSED: "Closed",
  SPAM: "Spam",
};

export const APPLICATION_STATUS_LABELS: Record<string, string> = {
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under Review",
  SHORTLISTED: "Shortlisted",
  INTERVIEW: "Interview",
  OFFERED: "Offered",
  REJECTED: "Rejected",
};

export const SUBSCRIBER_STATUS_LABELS: Record<string, string> = {
  PENDING: "Pending",
  SUBSCRIBED: "Subscribed",
  UNSUBSCRIBED: "Unsubscribed",
};

export const CAMPAIGN_STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SENDING: "Sending",
  SENT: "Sent",
  FAILED: "Failed",
};

export function statusLabel(map: Record<string, string>, status: string): string {
  return map[status] ?? status.replace(/_/g, " ").toLowerCase();
}