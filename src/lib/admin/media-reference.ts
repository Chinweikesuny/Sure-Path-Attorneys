import { db } from "@/lib/db";

export type MediaReference =
  | { model: "TeamMember" | "Article" | "MonthlyReport" | "Matter document"; label: string }
  | null;

/**
 * Media reference guard — exact URL values and direct Media relations.
 *
 * TeamMember, Article and MonthlyReport reference media through stored URL
 * strings; MonthlyReport links to Media directly (`coverMediaId`/`pdfMediaId`)
 * and Phase 22 adds the same direct links for Article (`coverMediaId`) and
 * TeamMember (`photoMediaId`). This scans both the exact stored URL values and
 * the direct media relations so deleting a Media record that still backs live
 * public content is prevented. Exact-match only for URL strings — see the
 * manifest for the documented limitation (rewritten URL variants are not
 * detected).
 */
export async function mediaReferenceForUrls(urls: string[]): Promise<MediaReference> {
  const [teamMember, article, report] = await Promise.all([
    db.teamMember.findFirst({
      where: { photoUrl: { in: urls } },
      select: { id: true, name: true },
    }),
    db.article.findFirst({
      where: { coverUrl: { in: urls } },
      select: { id: true, title: true },
    }),
    db.monthlyReport.findFirst({
      where: { OR: [{ coverUrl: { in: urls } }, { pdfUrl: { in: urls } }] },
      select: { id: true, title: true },
    }),
  ]);

  if (teamMember) return { model: "TeamMember", label: teamMember.name };
  if (article) return { model: "Article", label: article.title };
  if (report) return { model: "MonthlyReport", label: report.title };
  return null;
}

/**
 * Direct Media relation guard — Article covers, TeamMember photos and
 * MonthlyReport covers/PDFs. A Media row selected for any of these cannot be
 * deleted while still referenced. (JobApplication CVs are guarded separately in
 * `media-actions.ts`.)
 */
export async function mediaReferenceForIds(mediaIds: string[]): Promise<MediaReference> {
  if (mediaIds.length === 0) return null;
  const [report, article, teamMember, matterDocument] = await Promise.all([
    db.monthlyReport.findFirst({
      where: { OR: [{ coverMediaId: { in: mediaIds } }, { pdfMediaId: { in: mediaIds } }] },
      select: { id: true, title: true },
    }),
    db.article.findFirst({
      where: { coverMediaId: { in: mediaIds } },
      select: { id: true, title: true },
    }),
    db.teamMember.findFirst({
      where: { photoMediaId: { in: mediaIds } },
      select: { id: true, name: true },
    }),
    db.documents.findFirst({
      where: { mediaId: { in: mediaIds }, matterId: { not: null } },
      select: { id: true, title: true },
    }),
  ]);
  if (report) return { model: "MonthlyReport", label: report.title };
  if (article) return { model: "Article", label: article.title };
  if (teamMember) return { model: "TeamMember", label: teamMember.name };
  if (matterDocument) return { model: "Matter document", label: matterDocument.title };
  return null;
}