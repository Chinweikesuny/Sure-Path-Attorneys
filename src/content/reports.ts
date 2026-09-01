/**
 * Monthly Insight Report content.
 *
 * The current report is a clearly identified PLACEHOLDER edition. It contains
 * no fabricated legal analysis and must be replaced with the firm's genuine
 * monthly publication before launch.
 *
 * In a later phase this content becomes the Prisma MonthlyReport model and
 * PDFs are stored and served securely from object storage.
 */

export type MonthlyReport = {
  slug: string;
  title: string;
  month: string;
  year: string;
  edition: string;
  executiveSummary: string;
  topics: { title: string; detail: string }[];
  contributors: string[];
  publishedAt: string;
  coverLabel: string;
  placeholder: boolean;
};

export const currentReport: MonthlyReport = {
  slug: "monthly-insight-report-august-2026",
  title: "Navigating the year ahead",
  month: "August",
  year: "2026",
  edition: "Volume 01 · Issue 01",
  executiveSummary:
    "This first, placeholder edition introduces the themes the firm will track over the coming months — governance fundamentals, the management of commercial disputes, and the regulatory currents shaping Nigerian business. The genuine monthly report will contain the firm's original commentary and analysis.",
  topics: [
    {
      title: "Governance and the board",
      detail: "Structural essentials every director should have in place.",
    },
    {
      title: "Disputes, managed early",
      detail: "Why strategy before proceedings protects commercial position.",
    },
    {
      title: "The regulatory horizon",
      detail: "A look at the rules reshaping the digital economy.",
    },
  ],
  contributors: ["Name to be added (Editor)"],
  publishedAt: "August 2026",
  coverLabel: "Monthly Insight Report — August 2026",
  placeholder: true,
};

export const previousReports: MonthlyReport[] = [
  {
    slug: "monthly-insight-report-july-2026",
    title: "Foundations for the year ahead",
    month: "July",
    year: "2026",
    edition: "Volume 01 · Preview Issue",
    executiveSummary:
      "A placeholder preview edition establishing the report's recurring editorial themes.",
    topics: [
      { title: "Introduction", detail: "Why we publish a monthly report." },
      { title: "Editorial calendar", detail: "The themes we intend to cover." },
    ],
    contributors: ["Name to be added (Editor)"],
    publishedAt: "July 2026",
    coverLabel: "Monthly Insight Report — July 2026",
    placeholder: true,
  },
];

export function getReport(slug: string): MonthlyReport | undefined {
  if (currentReport.slug === slug) return currentReport;
  return previousReports.find((report) => report.slug === slug);
}
