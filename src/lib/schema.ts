import { siteConfig } from "./site";

/**
 * JSON-LD structured data helpers. These produce schema.org-compatible
 * objects for the organisation, people, articles and the practice, injected
 * via <script type="application/ld+json"> in each page. Kept central so the
 * schema remains consistent and easy to extend.
 */

export function organizationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "LegalService",
    name: siteConfig.legalName,
    url: siteConfig.url,
    description: siteConfig.description,
    address: {
      "@type": "PostalAddress",
      streetAddress: `${siteConfig.contact.address.line1} ${siteConfig.contact.address.line2}`,
      addressLocality: siteConfig.contact.address.line3,
      addressCountry: "NG",
    },
    telephone: siteConfig.contact.phones,
    email: siteConfig.contact.email,
    openingHours: siteConfig.businessHours,
    sameAs: Object.values(siteConfig.social),
  } as const;
}

type PersonSchemaInput = {
  name: string;
  jobTitle?: string;
  description?: string;
  email?: string;
  telephone?: string;
  url?: string;
  image?: string;
  alumniOf?: string[];
};

export function personSchema(person: PersonSchemaInput) {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: person.name,
    jobTitle: person.jobTitle,
    description: person.description,
    email: person.email,
    telephone: person.telephone,
    image: person.image,
    url: person.url,
    ...(person.alumniOf?.length
      ? { alumniOf: person.alumniOf.map((name) => ({ "@type": "EducationalOrganization", name })) }
      : {}),
    worksFor: { "@type": "LegalService", name: siteConfig.legalName },
  };
}

type ArticleSchemaInput = {
  headline: string;
  description: string;
  datePublished: string;
  dateModified?: string;
  url: string;
  image?: string;
  authorName: string;
};

export function articleSchema(article: ArticleSchemaInput) {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: article.headline,
    description: article.description,
    datePublished: article.datePublished,
    dateModified: article.dateModified ?? article.datePublished,
    image: article.image,
    url: article.url,
    author: {
      "@type": "Person",
      name: article.authorName,
    },
    publisher: {
      "@type": "LegalService",
      name: siteConfig.legalName,
    },
    isPartOf: { "@type": "Website", name: siteConfig.name },
  };
}

/**
 * Returns a React-safe script tag rendered by a page to inject structured
 * data. (Intended for use within metadata-compatible JSON rendering.)
 */
export function jsonLd(data: unknown) {
  return JSON.stringify(data);
}
