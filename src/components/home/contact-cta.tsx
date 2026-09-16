import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { getSiteSettings } from "@/lib/site-settings";

/**
 * Closing contact CTA. A strong navy band with the firm's office and a clear
 * contact action, giving the homepage a decisive end point. The office address
 * is read from site settings so admin edits reflect here immediately.
 */
export async function ContactCta() {
  const t = await getTranslations("home.contactCta");
  const tCommon = await getTranslations("common");
  const { address } = (await getSiteSettings()).contact;
  return (
    <section className="bg-navy-800 text-paper">
      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-8">
            <Overline onDark>{t("overline")}</Overline>
            <h2 className="h1 mt-6 max-w-2xl text-paper">
              {t("heading")}
            </h2>
            <p className="lead mt-6 max-w-xl text-paper/70">
              {address.line1}
              {address.line2 ? `, ${address.line2}` : ""}
              {address.line3 ? `, ${address.line3}` : ""}.
            </p>
          </div>
          <div className="lg:col-span-4 lg:justify-self-end">
            <Button href="/contact" variant="on-dark" size="lg" className="w-full sm:w-auto">
              {tCommon("getInTouch")}
            </Button>
          </div>
        </div>
      </Container>
    </section>
  );
}