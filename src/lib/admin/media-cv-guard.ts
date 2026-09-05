import { db } from "@/lib/db";
import { MediaKind, MediaVisibility } from "@prisma/client";

/**
 * CV confidentiality guard (server-side).
 *
 * A Media record referenced by any `JobApplication.cvMediaId` MUST remain
 * `kind = CV` and `visibility = PRIVATE`, regardless of what the editor UI
 * submits. The constraint is checked against the actual DB relationship —
 * never against the (manipulable) current `kind` value or the frontend state.
 */
export async function assertCvPinned(input: {
  mediaId: string;
  kind: MediaKind;
  visibility: MediaVisibility;
}): Promise<{ allowed: true } | { allowed: false; error: string }> {
  const referenced = await db.jobApplication.findFirst({
    where: { cvMediaId: input.mediaId },
    select: { id: true },
  });
  if (!referenced) return { allowed: true };

  if (input.kind !== MediaKind.CV) {
    return {
      allowed: false,
      error:
        "This asset is attached to a job application as its CV. Its kind cannot be changed.",
    };
  }
  if (input.visibility !== MediaVisibility.PRIVATE) {
    return {
      allowed: false,
      error: "This asset is attached to a job application as its CV. It must remain private.",
    };
  }
  return { allowed: true };
}