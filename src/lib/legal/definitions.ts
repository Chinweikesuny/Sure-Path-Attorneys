/**
 * Legal page definitions.
 *
 * Single source of truth for the /legal pages so metadata, headings and the
 * footer links stay in step. No legal policy copy is fabricated here: the
 * pages themselves render clearly-marked, existing site content plus an honest
 * notice that the firm's full statement is pending approval.
 */

export type LegalPageDefinition = {
  slug: "privacy" | "terms";
  title: string;
  description: string;
  sections: { heading: string; body: readonly string[] }[];
};

export const LEGAL_PAGES: Record<LegalPageDefinition["slug"], LegalPageDefinition> = {
  privacy: {
    slug: "privacy",
    title: "Privacy Notice",
    description:
      "How Sure Path Attorneys handles personal information submitted through this website.",
    sections: [
      {
        heading: "What this page covers",
        body: [
          "This page will set out how the firm processes personal information collected through this website, including enquiries, newsletter subscriptions, job applications and premium report downloads.",
        ],
      },
      {
        heading: "Current status",
        body: [
          "The firm's full privacy notice is being prepared for approval and will be published here before the website launches publicly.",
        ],
      },
    ],
  },
  terms: {
    slug: "terms",
    title: "Terms of Use",
    description:
      "The terms that govern your use of the Sure Path Attorneys website.",
    sections: [
      {
        heading: "What this page covers",
        body: [
          "This page will set out the terms on which you may use this website, the limits on our liability, and the ground rules for the material we publish here.",
        ],
      },
      {
        heading: "Current status",
        body: [
          "The firm's full terms of use are being prepared for approval and will be published here before the website launches publicly.",
        ],
      },
    ],
  },
} as const;

export function legalPageHref(slug: LegalPageDefinition["slug"]): string {
  return `/legal/${slug}`;
}