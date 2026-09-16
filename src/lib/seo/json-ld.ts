/**
 * Safe JSON-LD emission.
 *
 * Pages embed structured data via inline `<script type="application/ld+json">`.
 * That requires an HTML-safe serializer: plain `JSON.stringify` output inserted
 * verbatim would let an untrusted `</script>` in a field break out of the tag.
 * This module escapes the characters that terminate or corrupt a script
 * element and provides centralized builders for the site's schemas.
 *
 * Framework-free (imports `siteConfig` only) so it is unit-testable.
 */

import { siteConfig } from "@/lib/site";

/** Escape a <script>-hostile character (and JSON-breaking line separators). */
function escapeScriptChar(char: string): string {
  switch (char) {
    case "<":
      return "\\u003c";
    case ">":
      return "\\u003e";
    case "&":
      return "\\u0026";
    case "\u2028":
      return "\\u2028";
    case "\u2029":
      return "\\u2029";
    default:
      return char;
  }
}

/**
 * Serialize arbitrary JSON-LD data so it can be placed inside a script tag.
 * The JSON is always emitted, and U+003C is escaped as `\u003c`, so the
 * sequence `</script` can never be produced by inserted values.
 */
export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/[<>&\u2028\u2029]/g, escapeScriptChar);
}

export function absoluteUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return new URL(path, siteConfig.url).toString();
}

export type OrganizationJsonLd = {
  "@context": "https://schema.org";
  "@type": "Organization";
  name: string;
  url: string;
  logo: string;
  description?: string;
  email?: string;
  telephone?: string[];
  address?: {
    "@type": "PostalAddress";
    streetAddress?: string;
    addressLocality?: string;
  };
  sameAs?: string[];
};

export type OrganizationJsonLdOverrides = {
  name?: string;
  description?: string;
  /** Custom logo URL from site settings; defaults to the bundled /logo.png. */
  logo?: string;
};

/** Firm-level schema for the home and about pages. */
export function organizationJsonLd(overrides?: OrganizationJsonLdOverrides): OrganizationJsonLd {
  const { contact, social } = siteConfig;
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: overrides?.name ?? siteConfig.legalName,
    url: siteConfig.url,
    logo: overrides?.logo ? absoluteUrl(overrides.logo) : absoluteUrl("/logo.png"),
    description: overrides?.description ?? siteConfig.description,
    email: contact.email,
    telephone: [...contact.phones],
    address: {
      "@type": "PostalAddress",
      streetAddress: contact.address.line1,
      addressLocality: contact.address.line3,
    },
    sameAs: Object.values(social)
      .filter((entry) => entry.confirmed && entry.url)
      .map((entry) => entry.url),
  };
}

export type JobPostingJsonLdInput = {
  title: string;
  description: string;
  datePosted?: string;
  identifiers?: { department: string | null; location: string | null };
  employmentType?: string;
};

const EMPLOYMENT_TYPE_MAP: Record<string, string> = {
  FULL_TIME: "FULL_TIME",
  PART_TIME: "PART_TIME",
  CONTRACT: "CONTRACT",
  INTERNSHIP: "INTERNSHIP",
};

/** W3C JobPosting schema for a published vacancy. */
export function jobPostingJsonLd(
  slug: string,
  job: JobPostingJsonLdInput,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: job.description,
    datePosted: job.datePosted,
    employmentType: job.employmentType
      ? (EMPLOYMENT_TYPE_MAP[job.employmentType] ?? "OTHER")
      : undefined,
    hiringOrganization: {
      "@type": "Organization",
      name: siteConfig.legalName,
      sameAs: siteConfig.url,
    },
    jobLocation:
      job.identifiers?.location || job.identifiers?.department
        ? {
            "@type": "Place",
            name: job.identifiers.location ?? siteConfig.contact.address.line3,
          }
        : undefined,
    url: absoluteUrl(`/careers/${slug}`),
  };
}

export type PublicationJsonLdInput = {
  title: string;
  description?: string | null;
  image?: string | null;
  authorName: string;
  datePublished?: string;
  dateModified?: string;
};

export function articleJsonLd(slug: string, article: PublicationJsonLdInput): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description ?? undefined,
    image: article.image ? absoluteUrl(article.image) : undefined,
    author: { "@type": "Person", name: article.authorName },
    datePublished: article.datePublished,
    dateModified: article.dateModified ?? article.datePublished,
    publisher: { "@type": "Organization", name: siteConfig.legalName, url: siteConfig.url },
    mainEntityOfPage: absoluteUrl(`/insights/${slug}`),
    inLanguage: siteConfig.locale,
  };
}

export function reportJsonLd(slug: string, report: PublicationJsonLdInput): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: report.title,
    description: report.description ?? undefined,
    image: report.image ? absoluteUrl(report.image) : undefined,
    author: { "@type": "Person", name: report.authorName },
    datePublished: report.datePublished,
    dateModified: report.dateModified ?? report.datePublished,
    publisher: { "@type": "Organization", name: siteConfig.legalName, url: siteConfig.url },
    mainEntityOfPage: absoluteUrl(`/reports/${slug}`),
    inLanguage: siteConfig.locale,
  };
}

export function personJsonLd(slug: string, person: {
  name: string;
  jobTitle?: string | null;
  description?: string | null;
  image?: string | null;
}): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: person.name,
    jobTitle: person.jobTitle ?? undefined,
    description: person.description ?? undefined,
    image: person.image ? absoluteUrl(person.image) : undefined,
    url: absoluteUrl(`/our-people/${slug}`),
    worksFor: { "@type": "Organization", name: siteConfig.legalName },
  };
}