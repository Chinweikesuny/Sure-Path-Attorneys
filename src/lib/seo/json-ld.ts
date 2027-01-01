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

/** Canonical URL for an unprefixed logical path, optionally locale-prefixed. */
function canonicalUrl(path: string, locale?: string): string {
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return locale ? absoluteUrl(`/${locale}${suffix}`) : absoluteUrl(suffix);
}

/** Convert CMS Markdown into readable plain text for JobPosting `description`. */
export function plainTextDescription(markdown: string, maxLength = 10_000): string {
  const text = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s*/gm, "")
    .replace(/^\s*[-*+]\s+/gm, "\n")
    .replace(/^\s*\d+\.\s+/gm, "\n")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
  return text.length > maxLength ? `${text.slice(0, maxLength - 1).trim()}…` : text;
}

const PUBLISHER_LOGO = () => ({
  "@type": "ImageObject" as const,
  url: absoluteUrl("/logo.png"),
});

const publisherJsonLd = () => ({
  "@type": "Organization" as const,
  name: siteConfig.legalName,
  url: siteConfig.url,
  logo: PUBLISHER_LOGO(),
});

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
    addressCountry?: string;
  };
  sameAs?: string[];
};

export type OrganizationJsonLdOverrides = {
  name?: string;
  legalName?: string;
  description?: string;
  /** Custom logo URL from site settings; defaults to the bundled /logo.png. */
  logo?: string;
  url?: string;
  email?: string;
  phones?: string[];
  address?: { line1: string; line2?: string; line3?: string };
  social?: Record<string, { url: string; confirmed: boolean }>;
};

/** Structural shape accepted from `getSiteSettings()` without DB coupling. */
export type SiteSettingsLike = {
  name: string;
  legalName: string;
  description: string;
  logo: { src: string };
  contact: {
    email: string;
    phones: string[];
    address: { line1: string; line2: string; line3: string };
  };
  social: Record<string, { url: string; confirmed: boolean }>;
};

export function organizationOverridesFromSettings(settings: SiteSettingsLike): OrganizationJsonLdOverrides {
  return {
    name: settings.name || settings.legalName,
    legalName: settings.legalName,
    description: settings.description,
    logo: settings.logo.src,
    email: settings.contact.email,
    phones: settings.contact.phones,
    address: settings.contact.address,
    social: settings.social,
  };
}

function confirmedSameAs(social?: Record<string, { url: string; confirmed: boolean }>): string[] {
  const source = social ?? siteConfig.social;
  return Object.values(source)
    .filter((entry) => entry.confirmed && Boolean(entry.url))
    .map((entry) => entry.url);
}

/** Firm-level schema for the home, about and contact pages. */
export function organizationJsonLd(overrides?: OrganizationJsonLdOverrides): OrganizationJsonLd {
  const contact = siteConfig.contact;
  const email = (overrides?.email ?? contact.email).trim();
  const phones = (overrides?.phones ?? contact.phones).filter(Boolean);
  const address = overrides?.address ?? contact.address;
  const sameAs = confirmedSameAs(overrides?.social);

  const streetAddress = [address.line1, address.line2].filter(Boolean).join(", ");

  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: overrides?.name ?? siteConfig.legalName,
    url: overrides?.url ?? siteConfig.url,
    logo: overrides?.logo ? absoluteUrl(overrides.logo) : absoluteUrl("/logo.png"),
    description: overrides?.description ?? siteConfig.description,
    // Never advertise a .example placeholder address to Knowledge Graph.
    ...(email && !email.endsWith(".example") ? { email } : {}),
    ...(phones.length > 0 ? { telephone: phones } : {}),
    ...(streetAddress || address.line3
      ? {
          address: {
            "@type": "PostalAddress" as const,
            ...(streetAddress ? { streetAddress } : {}),
            ...(address.line3 ? { addressLocality: address.line3 } : {}),
            addressCountry: "NG",
          },
        }
      : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export type JobPostingJsonLdInput = {
  title: string;
  description: string;
  datePosted?: string;
  validThrough?: string;
  identifiers?: { department: string | null; location: string | null };
  employmentType?: string;
};

const EMPLOYMENT_TYPE_MAP: Record<string, string> = {
  FULL_TIME: "FULL_TIME",
  PART_TIME: "PART_TIME",
  CONTRACT: "CONTRACT",
  INTERNSHIP: "INTERNSHIP",
};

/** W3C JobPosting schema for a published vacancy. Pass `locale` for canonical locale URLs. */
export function jobPostingJsonLd(
  slug: string,
  job: JobPostingJsonLdInput,
  locale?: string,
): Record<string, unknown> {
  const locality = (job.identifiers?.location || "Abuja")
    .replace(/,\s*Nigeria$/i, "")
    .trim() || "Abuja";

  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    description: job.description,
    datePosted: job.datePosted,
    ...(job.validThrough ? { validThrough: job.validThrough } : {}),
    ...(job.identifiers?.department ? { industry: job.identifiers.department } : {}),
    employmentType: job.employmentType
      ? (EMPLOYMENT_TYPE_MAP[job.employmentType] ?? "OTHER")
      : undefined,
    hiringOrganization: {
      "@type": "Organization",
      name: siteConfig.legalName,
      sameAs: siteConfig.url,
      logo: absoluteUrl("/logo.png"),
    },
    jobLocation: {
      "@type": "Place",
      name: job.identifiers?.location ?? locality,
      address: {
        "@type": "PostalAddress",
        addressLocality: locality,
        addressCountry: "NG",
      },
    },
    url: canonicalUrl(`/careers/${slug}`, locale),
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

export function articleJsonLd(
  slug: string,
  article: PublicationJsonLdInput,
  locale?: string,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.title,
    description: article.description ?? undefined,
    image: article.image ? absoluteUrl(article.image) : undefined,
    author: { "@type": "Person", name: article.authorName },
    datePublished: article.datePublished,
    dateModified: article.dateModified ?? article.datePublished,
    publisher: publisherJsonLd(),
    mainEntityOfPage: canonicalUrl(`/insights/${slug}`, locale),
    inLanguage: locale ?? siteConfig.locale,
  };
}

export function reportJsonLd(
  slug: string,
  report: PublicationJsonLdInput,
  locale?: string,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: report.title,
    description: report.description ?? undefined,
    image: report.image ? absoluteUrl(report.image) : undefined,
    author: { "@type": "Person", name: report.authorName },
    datePublished: report.datePublished,
    dateModified: report.dateModified ?? report.datePublished,
    publisher: publisherJsonLd(),
    mainEntityOfPage: canonicalUrl(`/reports/${slug}`, locale),
    inLanguage: locale ?? siteConfig.locale,
  };
}

export function personJsonLd(
  slug: string,
  person: {
    name: string;
    jobTitle?: string | null;
    description?: string | null;
    image?: string | null;
  },
  locale?: string,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: person.name,
    jobTitle: person.jobTitle ?? undefined,
    description: person.description ?? undefined,
    image: person.image ? absoluteUrl(person.image) : undefined,
    url: canonicalUrl(`/our-people/${slug}`, locale),
    worksFor: { "@type": "Organization", name: siteConfig.legalName, url: siteConfig.url },
  };
}
