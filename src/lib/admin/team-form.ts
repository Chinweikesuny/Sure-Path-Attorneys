import type { PublishStatus } from "@prisma/client";
import type { MediaIntentMode } from "@/lib/admin/media-resolution";

/**
 * Shared team-editor contract between the client form and the server actions.
 *
 * Deliberately a plain, serialisable DTO: the client form reads/writes these
 * values through FormData and the server actions are the only writers to the
 * database. No Prisma model instances ever cross the client boundary.
 */

export type { MediaIntentMode };

/** The editable shape of a team member as presented by the editor. */
export type TeamMemberDraft = {
  /** Present when editing an existing record. */
  id?: string;
  name: string;
  slug: string;
  title: string;
  position: string;
  shortBio: string;
  bio: string;
  education: string[];
  qualifications: string[];
  memberships: string[];
  publications: string[];
  barAdmissions: string[];
  languages: string[];
  email: string | null;
  /**
   * Profile photograph state (Phase 22). `photoUrl` is the derived/legacy URL
   * the public site renders; `photoMediaId` links the Media Library row when
   * one is selected; `photoImageMode` carries the explicit preserve/select/
   * clear intent. The server re-validates selection on every save.
   */
  photoUrl: string | null;
  photoMediaId: string | null;
  photoImageMode: MediaIntentMode;
  photoAlt: string | null;
  featured: boolean;
  order: number;
  status: PublishStatus;
  seoTitle: string | null;
  seoDescription: string | null;
  practiceAreaIds: string[];
};

/** Per-field validation messages, keyed by the form input's `name`. */
export type TeamFormFieldErrors = {
  name?: string;
  slug?: string;
  title?: string;
  position?: string;
  shortBio?: string;
  email?: string;
  order?: string;
  practiceAreas?: string;
  bio?: string;
  photoMediaId?: string;
  status?: string;
};

/** Result returned by the team server actions to the client form. */
export type TeamFormState = {
  ok?: boolean;
  /** General (non-field) error, surfaced at the top of the form. */
  error?: string;
  fieldErrors?: TeamFormFieldErrors;
};

/** A practice-area option for the assignment checklist. */
export type PracticeAreaOption = {
  id: string;
  name: string;
  slug: string;
};