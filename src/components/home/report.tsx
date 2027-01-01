import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Container } from "@/components/ui/container";
import { Button } from "@/components/ui/button";
import { Arrow } from "@/components/ui/arrow";
import { ReportCover } from "@/components/content/report-cover";
import { getCurrentReport } from "@/lib/queries/reports";

export async function Report() {
  const t = await getTranslations("home.report");
  const current = await getCurrentReport();
  if (!current) return null;

  return (
    <section className="bg-sand">
      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12 lg:gap-10">
          <div className="grid gap-6 lg:col-span-12 lg:grid-cols-12 lg:items-end lg:row-start-1">
            <div className="lg:col-span-8">
              <h2 className="inline-flex items-center gap-3">
                <span className="gold-rule" aria-hidden="true" />
                <span className="overline text-gold-600">{t("overline")}</span>
              </h2>
            </div>
            <div className="lg:col-span-4 lg:justify-self-end">
              <p className="max-w-sm text-[1rem] leading-relaxed text-ink-soft">
                {t("body")}
              </p>
            </div>
          </div>

          <div className="lg:col-start-8 lg:col-span-5 lg:row-start-2">
            <ReportCover
              href={`/reports/${current.slug}`}
              issueLabel={current.issueLabel}
              imageUrl={current.coverUrl}
              className="shadow-[0_24px_60px_-30px_rgba(8,24,64,0.28)] lg:aspect-auto lg:h-full"
            />
          </div>

          <div className="flex flex-col lg:col-start-1 lg:col-span-7 lg:row-start-2">
            <p className="text-[0.8125rem] uppercase tracking-[0.18em] text-ink-faint">
              {current.issueLabel}
            </p>
            <h3 className="h1 mt-4 max-w-3xl">
              <Link
                href={`/reports/${current.slug}`}
                className="text-navy-900 transition-colors duration-[var(--duration-fast)] hover:text-gold-700 focus-visible:outline-2 focus-visible:outline-offset-4"
              >
                {current.title}
              </Link>
            </h3>
            <p className="mt-7 max-w-xl text-[1rem] leading-relaxed text-ink-soft">{current.summary}</p>
            <div className="mt-10 flex flex-wrap gap-4 lg:mt-auto lg:pt-10">
              <Button
                href={`/reports/${current.slug}`}
                variant="gold"
                size="md"
                className="group"
              >
                {t("readReport")}
                <Arrow className="group-hover:translate-x-1" />
              </Button>
              <Button href="/reports/archive" variant="outline" size="md">
                {t("viewArchive")}
              </Button>
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
