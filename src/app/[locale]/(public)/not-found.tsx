import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Section } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Page not found",
  robots: { ...NOINDEX_ROBOTS },
  alternates: { canonical: null },
};

/**
 * Accessible 404 page. Retains the public shell (header/footer render via the
 * root layout) with a clear, on-brand editorial treatment.
 */
export default async function NotFound() {
  const t = await getTranslations("errors");
  const commonT = await getTranslations("common");

  return (
    <Section tone="paper" size="default">
      <Container>
        <div className="flex flex-col gap-6">
          <p className="overline text-gold-600">{t("notFoundOverline")}</p>
          <h1 className="h1 text-navy-900">{t("notFoundHeading")}</h1>
          <p className="lead max-w-xl">
            {t("notFoundBody")}
          </p>
          <div className="mt-4">
            <Button href="/" variant="solid">
              {commonT("returnHome")}
            </Button>
          </div>
        </div>
      </Container>
    </Section>
  );
}
