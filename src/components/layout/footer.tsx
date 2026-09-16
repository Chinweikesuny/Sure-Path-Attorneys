import { getTranslations } from "next-intl/server";
import { Link as LocaleLink } from "@/i18n/navigation";
import { getSiteSettings } from "@/lib/site-settings";
import { Brand } from "./brand";
import { Container } from "@/components/ui/container";
import { NewsletterForm } from "@/components/ui/newsletter-form";
import { LEGAL_PAGES, legalPageHref } from "@/lib/legal/definitions";

const quickLinks = [
  { labelKey: "about", href: "/about" },
  { labelKey: "ourPeople", href: "/our-people" },
  { labelKey: "practiceAreas", href: "/practice-areas" },
  { labelKey: "insights", href: "/insights" },
  { labelKey: "monthlyInsightReport", href: "/reports" },
  { labelKey: "careers", href: "/careers" },
  { labelKey: "contact", href: "/contact" },
  { labelKey: "search", href: "/search" },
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
 * social profiles, description) are read from site settings; interface copy is
 * resolved from the active locale's catalog.
 */
export async function Footer() {
  const settings = await getSiteSettings();
  const tFooter = await getTranslations("footer");
  const tNav = await getTranslations("nav");
  const tCommon = await getTranslations("common");

  /** Only confirmed social profiles are rendered (empty URLs are hidden). */
  const socials = (
    [
      { label: tFooter("linkedin"), value: settings.social.linkedin },
      { label: tFooter("x"), value: settings.social.x },
      { label: tFooter("instagram"), value: settings.social.instagram },
      { label: tFooter("facebook"), value: settings.social.facebook },
    ] as const
  ).filter((social) => social.value.confirmed);

  return (
    <footer className="bg-navy-900 text-paper">
      <Container size="wide" className="pt-[var(--spacing-section-sm)] pb-12">
        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand + description */}
          <div className="lg:col-span-4">
            <Brand name={settings.name} logoSrc={settings.logo.src} />
            <p className="mt-6 max-w-sm text-small leading-relaxed text-paper/60">
              {settings.tagline}. {settings.description}
            </p>
          </div>

          {/* Quick links */}
          <nav aria-label={tFooter("explore")} className="lg:col-span-3">
            <p className="overline text-gold-300">{tFooter("explore")}</p>
            <ul className="mt-6 flex flex-col gap-3">
              {quickLinks.map((link) => (
                <li key={link.href}>
                  <LocaleLink
                    href={link.href}
                    className="text-[0.9375rem] text-paper/75 transition-colors hover:text-gold-300"
                  >
                    {tNav(link.labelKey)}
                  </LocaleLink>
                </li>
              ))}
            </ul>
          </nav>

          {/* Practice areas */}
          <div className="lg:col-span-2">
            <p className="overline text-gold-300">{tFooter("practice")}</p>
            <ul className="mt-6 flex flex-col gap-3">
              {practiceAreas.map((area) => (
                <li key={area}>
                  <LocaleLink
                    href="/practice-areas"
                    className="text-[0.9375rem] text-paper/75 transition-colors hover:text-gold-300"
                  >
                    {area}
                  </LocaleLink>
                </li>
              ))}
            </ul>
          </div>

          {/* Contact */}
          <div className="lg:col-span-3">
            <p className="overline text-gold-300">{tFooter("contactOverline")}</p>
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
          <p className="overline text-gold-300">{tFooter("newsletterOverline")}</p>
          <h2 className="mt-3 max-w-md font-serif text-xl text-paper">
            {tFooter("newsletterHeading")}
          </h2>
          <p className="mt-2 max-w-md text-small leading-relaxed text-paper/60">
            {tFooter("newsletterBody")}
          </p>
          <div className="mt-6 max-w-md">
            <NewsletterForm onDark />
            <p className="mt-3 text-small text-paper/50">
              {tFooter("newsletterConsent")}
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
            © {new Date().getFullYear()} {settings.legalName}. {tCommon("allRightsReserved")}
          </p>
          <div className="flex gap-6">
            {Object.values(LEGAL_PAGES).map((page) => (
              <LocaleLink key={page.slug} href={legalPageHref(page.slug)} className="hover:text-paper/80">
                {page.slug === "privacy" ? tFooter("privacy") : tFooter("terms")}
              </LocaleLink>
            ))}
          </div>
        </Container>
      </div>
    </footer>
  );
}
