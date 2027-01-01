import type { MediaKind, MediaVisibility } from "@prisma/client";

/**
 * Shared media-editor contract between the client form and the server
 * actions. Plain serialisable DTO — no Prisma model instances cross the
 * client boundary; the server actions remain the only writers to the DB.
 */

/** Uploadable media categories (server whitelist lives in the storage policy). */
export const UPLOADABLE_KINDS: MediaKind[] = [
  "IMAGE",
  "TEAM_PHOTO",
  "ARTICLE_COVER",
  "GENERAL_IMAGE",
  "VIDEO",
  "AUDIO",
  "DOCUMENT",
  "MONTHLY_REPORT",
  "CV",
  "GENERAL_DOCUMENT",
];

export const MEDIA_KIND_LABELS: Record<MediaKind, string> = {
  IMAGE: "Image",
  VIDEO: "Video",
  DOCUMENT: "Document",
  AUDIO: "Audio",
  OTHER: "Other",
  TEAM_PHOTO: "Team photo",
  ARTICLE_COVER: "Article cover",
  GENERAL_IMAGE: "General image",
  MONTHLY_REPORT: "Monthly report",
  CV: "CV / resume",
  GENERAL_DOCUMENT: "General document",
};

export const VISIBILITY_LABELS: Record<MediaVisibility, string> = {
  PUBLIC: "Public",
  PRIVATE: "Private",
};

/** Editable metadata for an existing media record. */
export type MediaDraft = {
  id: string;
  kind: MediaKind;
  title: string | null;
  alt: string | null;
  description: string | null;
  visibility: MediaVisibility;
};

/** Per-field validation messages, keyed by the form input's `name`. */
export type MediaFormFieldErrors = {
  title?: string;
  alt?: string;
  description?: string;
  visibility?: string;
  kind?: string;
};

/** Result returned by the media server actions to the client form. */
export type MediaFormState = {
  ok?: boolean;
  id?: string;
  error?: string;
  fieldErrors?: MediaFormFieldErrors;
};