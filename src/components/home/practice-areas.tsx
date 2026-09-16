import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { PracticeAreaList } from "@/components/content/practice-area-list";
import { getPublishedPracticeAreas } from "@/lib/queries/practice-areas";

/**
 * Homepage practice-area index. Uses the shared editorial list (numbered,
 * large typographic names, fine dividers) rather than a grid of identical
 * cards.
 */
export async function PracticeAreas() {
  const t = await getTranslations("home.practiceAreas");
  const areas = await getPublishedPracticeAreas();

  return (
    <section>
      <Container className="py-[var(--spacing-section)]">
        <div className="mb-12 grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <Overline>{t("overline")}</Overline>
            <h2 className="h1 mt-6 text-navy-900">
              {t("heading")}
            </h2>
          </div>
          <div className="lg:col-span-4 lg:justify-self-end">
            <p className="max-w-sm text-[0.9375rem] text-ink-soft">
              {t("body")}
            </p>
          </div>
        </div>

        <PracticeAreaList areas={areas} />

        <div className="mt-12">
          <Button href="/practice-areas" variant="ghost">
            {t("cta")}
          </Button>
        </div>
      </Container>
    </section>
  );
}