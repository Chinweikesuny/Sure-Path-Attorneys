import { db } from "@/lib/db";

export type MediaReference =
  | { model: "TeamMember" | "Article" | "MonthlyReport"; label: string }
  | null;

/**
 * Least-invasive media reference guard.
 *
 * JobApplication has a real FK to Media (cvMediaId); TeamMember, Article and
 * MonthlyReport reference media only through stored URL strings. This scans the
 * exact URL values in those CMS fields to prevent deleting a Media record that
 * still backs live public content. Exact-match only — see the manifest for the
 * documented limitation (rewritten URL variants are not detected).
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