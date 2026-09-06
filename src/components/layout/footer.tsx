import Link from "next/link";
import { getSiteSettings } from "@/lib/site-settings";
import { Brand } from "./brand";
import { Container } from "@/components/ui/container";
import { NewsletterForm } from "@/components/ui/newsletter-form";
import { LEGAL_PAGES, legalPageHref } from "@/lib/legal/definitions";

const quickLinks = [
  { label: "About", href: "/about" },
  { label: "Our People", href: "/our-people" },
  { label: "Practice Areas", href: "/practice-areas" },
  { label: "Insights", href: "/insights" },
  { label: "Monthly Insight Report", href: "/reports" },
  { label: "Careers", href: "/careers" },
  { label: "Contact", href: "/contact" },
  { label: "Search the site", href: "/search" },
];

// [[PLACEHOLDER]] — representative practice links; final list defined by the firm.
const practiceAreas = [
  "Corporate & Commercial Law",
  "Dispute Resolution & Litigation",
  "Energy & Natural Resources",
  "Banking & Finance",
  "Tax",
  "Intellectual Property",
];

/**
 * Multi-column public footer. Establishes navigation, practice areas, contact
 * and any social links, with a legal bar beneath. Content strings (contact,
 * social profiles, description) are read from site settings.
 */
export async function Footer() {
  const settings = await getSiteSettings();

  /** Only confirmed social profiles are rendered (empty URLs are hidden). */
  const socials = (
    [
      { label: "LinkedIn", value: settings.social.linkedin },
      { label: "X", value: settings.social.x },
      { label: "Instagram", value: settings.social.instagram },
      { label: "Facebook", value: settings.social.facebook },
    ] as const
  ).filter((social) => social.value.confirmed);

  return (
    <footer className="bg-navy-900 text-paper">
      <Container size="wide" className="pt-[var(--spacing-section-sm)] pb-12">
        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand + description */}
          <div className="lg:col-span-4">
            <Brand name={settings.name} />
            <p className="mt-6 max-w-sm text-small leading-relaxed text-paper/60">
              {settings.tagline}. {settings.description}
            </p>
          </div>

          {/* Quick links */}
          <nav aria-label="Footer" className="lg:col-span-3">
            <p className="overline text-gold-300">Explore</p>
            <ul className="mt-6 flex flex-col gap-3">
              {quickLinks.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-[0.9375rem] text-paper/75 transition-colors hover:text-gold-300"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          {/* Practice areas */}
          <div className="lg:col-span-2">
            <p className="overline text-gold-300">Practice</p>
            <ul className="mt-6 flex flex-col gap-3">
              {practiceAreas.map((area) => (
                <li key={area}>
                  <Link
                    href="/practice-areas"
                    className="text-[0.9375rem] text-paper/75 transition-colors hover:text-gold-300"
                  >
                    {area}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div className="lg:col-span-3">
            <p className="overline text-gold-300">Contact</p>
            <address className="mt-6 flex flex-col gap-3 not-italic text-[0.9375rem] leading-relaxed text-paper/75">
              <span>
                {settings.contact.address.line1}
                <br />
                {settings.contact.address.line2}
                <br />
                {settings.contact.address.line3}
              </span>
              {settings.contact.phones.map((phone) => (
                <a key={phone} href={`tel:${phone.replace(/\s/g, "")}`} className="hover:text-gold-300">
                  {phone}
                </a>
              ))}
              <a href={`mailto:${settings.contact.email}`} className="hover:text-gold-300">
                {settings.contact.email}
              </a>
            </address>
          </div>
        </div>

        {/* Newsletter — the primary subscription surface */}
        <div className="mt-14 border-t border-[var(--color-line-on-dark)] pt-10">
          <p className="overline text-gold-300">Newsletter</p>
          <h2 className="mt-3 max-w-md font-serif text-xl text-paper">
            Insight from the firm, in your inbox.
          </h2>
          <p className="mt-2 max-w-md text-small leading-relaxed text-paper/60">
            A short monthly briefing on legal developments affecting businesses
            in Nigeria. No spam — unsubscribe at any time.
          </p>
          <div className="mt-6 max-w-md">
            <NewsletterForm onDark />
            <p className="mt-3 text-small text-paper/50">
              By subscribing, you agree to receive the Sure Path newsletter by
              email. Confirmation is required before you are added, and you can
              unsubscribe at any time.
            </p>
          </div>
        </div>

        {/* Social */}
        <div className="mt-12 flex flex-wrap items-center gap-6">
          {socials.map((social) => (
            <a
              key={social.label}
              href={social.value.url}
              target="_blank"
              rel="noopener noreferrer"
              className="overline !text-[0.6875rem] text-paper/60 transition-colors hover:text-gold-300"
            >
              {social.label}
            </a>
          ))}
        </div>
      </Container>

      {/* Legal bar */}
      <div className="border-t border-[var(--color-line-on-dark)]">
        <Container className="flex flex-col gap-2 py-6 text-[0.8125rem] text-paper/45 sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} {settings.legalName}. All rights reserved.
          </p>
          <div className="flex gap-6">
            {Object.values(LEGAL_PAGES).map((page) => (
              <Link key={page.slug} href={legalPageHref(page.slug)} className="hover:text-paper/80">
                {page.slug === "privacy" ? "Privacy" : "Terms"}
              </Link>
            ))}
          </div>
        </Container>
      </div>
    </footer>
  );
}
