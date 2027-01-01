import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { getSiteSettings } from "@/lib/site-settings";

export async function ContactCta() {
  const t = await getTranslations("home.contactCta");
  const tCommon = await getTranslations("common");
  const { address } = (await getSiteSettings()).contact;
  return (
    <section className="bg-navy-800 text-paper">
      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <Overline onDark>{t("overline")}</Overline>
            <h2 className="h1 mt-6 max-w-3xl text-paper">
              {t("heading")}
            </h2>
            <p className="mt-7 max-w-2xl text-[1.02rem] leading-relaxed text-paper/72">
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
