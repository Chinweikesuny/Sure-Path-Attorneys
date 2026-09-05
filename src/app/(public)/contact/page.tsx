import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { ContactForm } from "@/components/ui/contact-form";
import { buildMetadata } from "@/lib/seo";
import { getSiteSettings } from "@/lib/site-settings";

export const metadata = buildMetadata({
  title: "Contact",
  description:
    "Contact Sure Path Attorneys. Reach the firm by phone, email or in writing, or send a message through the online form.",
  path: "/contact",
});

export default async function ContactPage() {
  const settings = await getSiteSettings();
  const { address, phones, email, careersEmail } = settings.contact;
  return (
    <div>
      <PageHeader
        overline="Contact"
        title="Let&rsquo;s talk."
        lead="Whether you are structuring a transaction, facing a dispute or navigating a regulatory question, we would be glad to discuss how we can help."
      />

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          {/* Form */}
          <div className="lg:col-span-7">
            <Overline>Send a message</Overline>
            <div className="mt-6">
              <ContactForm />
            </div>
            <p className="mt-6 max-w-xl text-small text-ink-faint">
              Please do not include sensitive or confidential information in this
              form.
            </p>
          </div>

          {/* Contact details */}
          <div className="lg:col-span-5">
            <div className="border border-line bg-sand p-8">
              <Overline>Our office</Overline>
              <address className="mt-6 flex flex-col gap-1 not-italic text-[0.9375rem] leading-relaxed text-ink-soft">
                <span>{address.line1}</span>
                <span>{address.line2}</span>
                <span>{address.line3}</span>
              </address>

              <div className="mt-8">
                <p className="overline text-gold-600">By phone</p>
                {phones.map((phone) => (
                  <a
                    key={phone}
                    href={`tel:${phone.replace(/\s/g, "")}`}
                    className="mt-2 inline-block text-[0.9375rem] text-navy-900 hover:text-gold-600"
                  >
                    {phone}
                  </a>
                ))}
              </div>

              <div className="mt-8">
                <p className="overline text-gold-600">By email</p>
                <a
                  href={`mailto:${email}`}
                  className="mt-2 inline-block text-[0.9375rem] text-navy-900 hover:text-gold-600"
                >
                  {email}
                </a>
              </div>

              <div className="mt-8">
                <p className="overline text-gold-600">Working hours</p>
                <p className="mt-2 text-[0.9375rem] text-ink-soft">
                  {settings.businessHours}
                </p>
              </div>

              <div className="mt-8">
                <p className="overline text-gold-600">Careers</p>
                <a
                  href={`mailto:${careersEmail}`}
                  className="mt-2 inline-block text-[0.9375rem] text-navy-900 hover:text-gold-600"
                >
                  {careersEmail}
                </a>
              </div>
            </div>

            <p className="mt-6 max-w-xl text-[0.8125rem] leading-relaxed text-ink-faint">
              {settings.legalDisclaimer}
            </p>
          </div>
        </div>
      </Container>
    </div>
  );
}
