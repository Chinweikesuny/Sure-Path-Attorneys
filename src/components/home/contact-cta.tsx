import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/lib/site";

const { address } = siteConfig.contact;

/**
 * Closing contact CTA. A strong navy band with the firm's office and a clear
 * contact action, giving the homepage a decisive end point.
 */
export function ContactCta() {
  return (
    <section className="bg-navy-800 text-paper">
      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-8">
            <Overline onDark>Contact</Overline>
            <h2 className="h1 mt-6 max-w-2xl text-paper">
              Let&rsquo;s find the clear path forward.
            </h2>
            <p className="lead mt-6 max-w-xl text-paper/70">
              {address.line1}
              {address.line2 ? `, ${address.line2}` : ""}
              {address.line3 ? `, ${address.line3}` : ""}.
            </p>
          </div>
          <div className="lg:col-span-4 lg:justify-self-end">
            <Button href="/contact" variant="on-dark" size="lg" className="w-full sm:w-auto">
              Get in touch
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}
