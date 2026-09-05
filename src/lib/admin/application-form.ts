import type { ApplicationStatus } from "@prisma/client";

/**
 * Shared application form contract between the client form and the server
 * actions. Deliberately a plain, serialisable DTO: the client form reads and
 * writes these values through FormData and the server actions are the only
 * writers to the database. No Prisma model instances ever cross the client
 * boundary.
 */

/** The editable shape of a job application as presented by the editor. */
export type ApplicationDraft = {
  jobId: string;
  fullName: string;
  email: string;
  phone: string | null;
  coverLetter: string | null;
  /** Optional CV: present on the public form as a File (server side only). */
  cv?: File | null;
};

/** Per-field validation messages, keyed by the form input's `name`. */
export type ApplicationFormFieldErrors = {
  jobId?: string;
  fullName?: string;
  email?: string;
  phone?: string;
  coverLetter?: string;
  cv?: string;
};

/** Result returned by the application server actions to the client form. */
export type ApplicationFormState = {
  ok?: boolean;
  error?: string;
  fieldErrors?: ApplicationFormFieldErrors;
};

export const APPLICATION_STATUS_OPTIONS: { value: ApplicationStatus; label: string }[] = [
  { value: "SUBMITTED", label: "Submitted" },
  { value: "UNDER_REVIEW", label: "Under Review" },
  { value: "SHORTLISTED", label: "Shortlisted" },
  { value: "INTERVIEW", label: "Interview" },
  { value: "OFFERED", label: "Offered" },
  { value: "REJECTED", label: "Rejected" },
  { value: "WITHDRAWN", label: "Withdrawn" },
];
