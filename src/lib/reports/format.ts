/** Fields needed to render an edition's issue label. */
export type IssueLabelReport = {
  issueLabel: string;
  issueNumber: number | null;
  issueDate: Date | null;
};

/** Locale used for edition dates across the report surfaces. */
function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);
}

/**
 * Single source of truth for edition metadata (e.g.
 * "Issue 12 · North-West Sector Report · 12 March 2026"). Used by the listing,
 * archive and edition-row surfaces so every previous-edition reference reads
 * consistently.
 */
export function formatIssueLabel(report: IssueLabelReport): string {
  const parts: string[] = [];
  if (report.issueNumber) parts.push(`Issue ${report.issueNumber}`);
  parts.push(report.issueLabel);
  if (report.issueDate) {
    parts.push(formatDate(report.issueDate));
  }
  return parts.join(" · ");
}