import type { JobStatus, JobType } from "@prisma/client";

/**
 * Shared job-editor contract between the client form and the server actions.
 * Deliberately a plain, serialisable DTO: the client form reads and writes
 * these values through FormData and the server actions are the only writers
 * to the database. No Prisma model instances ever cross the client boundary.
 */

/** The editable shape of a job as presented by the editor. */
export type JobDraft = {
  /** Present when editing an existing record. */
  id?: string;
  title: string;
  slug: string;
  department: string;
  location: string;
  type: JobType;
  summary: string;
  description: string;
  requirements: string[];
  status: JobStatus;
  publishedAt: Date | null;
  seoTitle: string | null;
  seoDescription: string | null;
};

/** Per-field validation messages, keyed by the form input's `name`. */
export type JobFormFieldErrors = {
  title?: string;
  slug?: string;
  department?: string;
  location?: string;
  type?: string;
  summary?: string;
  description?: string;
  requirements?: string;
  status?: string;
};

/** Result returned by the job server actions to the client form. */
export type JobFormState = {
  ok?: boolean;
  /** General (non-field) error, surfaced at the top of the form. */
  error?: string;
  fieldErrors?: JobFormFieldErrors;
};

/** Selectable job type option. */
export type JobTypeOption = { value: JobType; label: string };

export const JOB_TYPE_OPTIONS: JobTypeOption[] = [
  { value: "FULL_TIME", label: "Full-time" },
  { value: "PART_TIME", label: "Part-time" },
  { value: "CONTRACT", label: "Contract" },
  { value: "INTERNSHIP", label: "Internship" },
];

export const JOB_STATUS_OPTIONS: { value: JobStatus; label: string }[] = [
  { value: "DRAFT", label: "Draft" },
  { value: "PUBLISHED", label: "Published" },
  { value: "CLOSED", label: "Closed" },
  { value: "ARCHIVED", label: "Archived" },
];
