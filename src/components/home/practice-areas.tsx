import { getTranslations } from "next-intl/server";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { PracticeAreaList } from "@/components/content/practice-area-list";
import { getPublishedPracticeAreas } from "@/lib/queries/practice-areas";

export async function PracticeAreas() {
  const t = await getTranslations("home.practiceAreas");
  const areas = await getPublishedPracticeAreas();

  return (
    <section className="bg-paper">
      <Container className="py-[var(--spacing-section)]">
        <div className="mb-14 grid gap-8 border-b border-line pb-10 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <Overline>{t("overline")}</Overline>
            <h2 className="h1 mt-6 max-w-3xl text-navy-900">
              {t("heading")}
            </h2>
          </div>
          <div className="lg:col-span-4 lg:justify-self-end">
            <p className="max-w-sm text-[1rem] leading-relaxed text-ink-soft">
              {t("body")}
            </p>
          </div>
        </div>

        <PracticeAreaList areas={areas} />

        <div className="mt-14">
          <Button href="/practice-areas" variant="ghost" className="group px-0 text-navy-900 hover:bg-transparent hover:text-gold-700">
            <span className="border-b border-line pb-1 transition-colors group-hover:border-gold-500">{t("cta")}</span>
          </Button>
        </div>
      </Container>
    </section>
  );
}

