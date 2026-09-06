/**
 * Central site configuration for the public website.
 *
 * Values here drive the global metadata, header navigation and footer.
 * They are a single source of truth so the admin theme/content settings can
 * eventually override them without touching components.
 *
 * NOTE: Anything marked  [[PLACEHOLDER]] is not yet confirmed and must be
 * replaced with the firm's real details before launch.
 */

export const siteConfig = {
  name: "Sure Path Attorneys",
  legalName: "Sure Path Attorneys",
  tagline: "Commercial, Dispute Resolution & Advisory",
  description:
    "Sure Path Attorneys is a full-service Nigerian law firm delivering precise, commercially-minded legal counsel and advocacy. Sophisticated advice, institutional discipline and a clear path forward.",
  // Overridable via NEXT_PUBLIC_SITE_URL; [[PLACEHOLDER]] fallback until set.
  url: process.env.NEXT_PUBLIC_SITE_URL || "https://surepathattorneys.example",
  locale: "en_NG",
  businessHours: "8:00am – 5:00pm, Monday to Friday", // [[PLACEHOLDER]]
  contact: {
    address: {
      line1: "No 10 Zambezi Crescent", // [[PLACEHOLDER]]
      line2: "Adjacent INEC Headquarters, Maitama", // [[PLACEHOLDER]]
      line3: "FCT, Abuja", // [[PLACEHOLDER]]
    },
    phones: ["+234 803 957 7007", "+234 815 620 7798"], // [[PLACEHOLDER]]
    email: "info@surepathattorneys.example", // [[PLACEHOLDER]]
    careersEmail: "careers@surepathattorneys.example", // [[PLACEHOLDER]]
  },
  social: {
    // Each entry is rendered only when `confirmed` is true (i.e. a real URL
    // has been provided). All are placeholders for now.
    linkedin: { url: "", confirmed: false },
    x: { url: "", confirmed: false },
    instagram: { url: "", confirmed: false },
    facebook: { url: "", confirmed: false },
  },
  legalDisclaimer:
    "The content of this website is provided for general information only and does not constitute legal advice. It is not intended to create a lawyer–client relationship. You should obtain legal advice on your specific circumstances.",
} as const;

export type NavChild = {
  label: string;
  href: string;
  description?: string;
};

export type NavItem = {
  label: string;
  href: string;
  children?: NavChild[];
};

/** Primary navigation (public website). */
export const nav: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Our People", href: "/our-people" },
  { label: "Practice Areas", href: "/practice-areas" },
  {
    label: "Insights",
    href: "/insights",
    children: [
      { label: "Articles", href: "/insights", description: "Legal commentary and analysis." },
      {
        label: "Monthly Insight Report",
        href: "/reports",
        description: "Our monthly publication, available to read online and as PDF.",
      },
    ],
  },
  { label: "Careers", href: "/careers" },
  { label: "Contact", href: "/contact" },
  { label: "Search", href: "/search" },
] as const;
