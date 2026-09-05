import { db } from "@/lib/db";

export type MediaReference =
  | { model: "TeamMember" | "Article" | "MonthlyReport"; label: string }
  | null;

/**
 * Least-invasive media reference guard.
 *
 * TeamMember, Article and MonthlyReport reference media through stored URL
 * strings; MonthlyReport additionally links to Media directly (Phase 8:
 * `coverMediaId`/`pdfMediaId`). This scans both the exact stored URL values and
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
 * Phase 8 — scan the direct Media relations on MonthlyReport so a Media row
 * that is selected as a report cover or PDF cannot be deleted while referenced.
 */
export async function mediaReferenceForIds(mediaIds: string[]): Promise<MediaReference> {
  if (mediaIds.length === 0) return null;
  const report = await db.monthlyReport.findFirst({
    where: { OR: [{ coverMediaId: { in: mediaIds } }, { pdfMediaId: { in: mediaIds } }] },
    select: { id: true, title: true },
  });
  if (report) return { model: "MonthlyReport", label: report.title };
  return null;
}