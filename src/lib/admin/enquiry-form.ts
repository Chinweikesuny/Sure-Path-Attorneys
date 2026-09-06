import type { EnquiryStatus } from "@prisma/client";

/**
 * Shared enquiry form contract between the public contact form, the admin UI
 * and the server actions. A plain, serialisable DTO — no Prisma model instances
 * ever cross the client boundary. Validation itself is authoritative server-side
 * in `enquiries-actions.ts`; the client only reads field errors back.
 */

/** The public shape a visitor submits through the contact form. */
export type PublicEnquiryDraft = {
  name: string;
  email: string;
  phone: string | null;
  subject: string | null;
  message: string;
};

/** Per-field validation messages, keyed by the form input's `name`. */
export type EnquiryFormFieldErrors = {
  name?: string;
  email?: string;
  phone?: string;
  subject?: string;
  message?: string;
  /** A form-level error unrelated to a single field (rate limit, spam guard). */
  form?: string;
};

/** Result returned by the enquiry server actions to the client. */
export type EnquiryFormState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: EnquiryFormFieldErrors;
};

/** Field size limits enforced server-side (and mirrored by client hints). */
export const ENQUIRY_LIMITS = {
  name: 120,
  email: 254,
  phone: 40,
  subject: 200,
  message: 5000,
} as const;

export const ENQUIRY_STATUS_LABEL: Record<EnquiryStatus, string> = {
  NEW: "New",
  IN_REVIEW: "In review",
  RESPONDED: "Responded",
  CLOSED: "Closed",
  SPAM: "Spam",
};

export const ENQUIRY_STATUS_OPTIONS: { value: EnquiryStatus; label: string }[] = [
  { value: "NEW", label: "New" },
  { value: "IN_REVIEW", label: "In review" },
  { value: "RESPONDED", label: "Responded" },
  { value: "CLOSED", label: "Closed" },
  { value: "SPAM", label: "Spam" },
];

export type EnquiryStatusTone =
  | "neutral"
  | "navy"
  | "gold"
  | "success"
  | "warning"
  | "danger";

export const ENQUIRY_STATUS_TONE: Record<EnquiryStatus, EnquiryStatusTone> = {
  NEW: "neutral",
  IN_REVIEW: "navy",
  RESPONDED: "success",
  CLOSED: "warning",
  SPAM: "danger",
};

/**
 * The valid status workflow. Plain TS object because Prisma's operator types
 * are awkward for graph lookups and this map is consumed by the admin editor
 * as well as the server-side transition guard.
 */
const TRANSITIONS: Record<EnquiryStatus, EnquiryStatus[]> = {
  NEW: ["IN_REVIEW", "RESPONDED", "CLOSED", "SPAM"],
  IN_REVIEW: ["RESPONDED", "CLOSED", "SPAM", "NEW"],
  RESPONDED: ["CLOSED", "IN_REVIEW", "SPAM"],
  CLOSED: ["NEW", "IN_REVIEW", "SPAM"],
  SPAM: ["NEW", "CLOSED"],
};

/** Valid `from → to` status transition, or null when the change is not allowed. */
export function canTransitionEnquiryStatus(
  from: EnquiryStatus,
  to: EnquiryStatus,
): boolean {
  if (from === to) return false;
  return (TRANSITIONS[from] ?? []).includes(to);
}

/**
 * Very conservative automatic spam heuristic (moved here from
 * `enquiries-actions` so the unit suite can pin the behaviour without loading
 * Next runtime modules). A submission is only auto-marked SPAM (still
 * persisted, recoverable, never destroyed) when it BOTH contains an
 * unsolicited URL AND a classic spam keyword. Genuine legal enquiries that
 * merely mention a link or a common word are not affected, and the result is
 * always overridable by an administrator.
 */
export function looksLikeSpam(draft: PublicEnquiryDraft): boolean {
  const combined = `${draft.name} ${draft.email} ${draft.subject ?? ""} ${draft.message}`.toLowerCase();
  const hasURL = /https?:\/\/|www\./.test(combined) || /\[url\s*=/i.test(combined);
  if (!hasURL) return false;
  return /\b(viagra|casino|lottery|porn|payday\s*loan|bitcoin|crypto|forex|penis|whatsapp\s*group|click\s*here\s*to\s*claim)\b/.test(
    combined,
  );
}