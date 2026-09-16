import { getTranslations } from "next-intl/server";
import { buildLocalizedMetadata } from "@/lib/seo";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Button } from "@/components/ui/button";
import { PracticeAreaList } from "@/components/content/practice-area-list";
import { getPublishedPracticeAreas } from "@/lib/queries/practice-areas";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return buildLocalizedMetadata({
    title: t("practiceAreasTitle"),
    description: t("practiceAreasDescription"),
    path: "/practice-areas",
    locale,
  });
}

export default async function PracticeAreasPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "practiceAreas.page" });
  const areas = await getPublishedPracticeAreas();

  return (
    <div>
      <PageHeader
        overline={t("overline")}
        title={t("heading")}
        lead={t("lead")}
      >
        <p className="text-small text-ink-faint">
          {t("body")}
        </p>
      </PageHeader>

      <Container className="py-[var(--spacing-section)]">
        <PracticeAreaList areas={areas} />

        <div className="mt-16 rounded-[var(--radius-blob)] border border-line bg-sand p-8">
          <h2 className="h3 text-navy-900">{t("needHelp")}</h2>
          <p className="mt-3 max-w-2xl text-[0.9375rem] text-ink-soft">
            {t("needHelpBody")}
          </p>
          <div className="mt-6">
            <Button href="/contact" variant="solid">
              {t("contactUs")}
            </Button>
          </div>
        </div>
      </Container>
    </div>
  );
}
