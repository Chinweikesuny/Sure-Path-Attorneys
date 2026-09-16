import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { Arrow } from "@/components/ui/arrow";
import { ReportCover } from "@/components/content/report-cover";
import { ReportEditionRow } from "@/components/content/report-edition-row";
import { buildLocalizedMetadata } from "@/lib/seo";
import { formatIssueLabel } from "@/lib/reports/format";
import { getCurrentReport, getPublishedReports } from "@/lib/queries/reports";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return buildLocalizedMetadata({
    title: t("reportsTitle"),
    description: t("reportsDescription"),
    path: "/reports",
    locale,
  });
}

export default async function ReportsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports.page" });
  const [current, published] = await Promise.all([
    getCurrentReport(),
    getPublishedReports(),
  ]);

  const previous = published.filter((report) => !current || report.id !== current.id);

  return (
    <div>
      <PageHeader
        overline={t("overline")}
        title={t("heading")}
        lead={t("lead")}
      >
        <p className="text-small text-ink-faint">
          {t("editionsNotice")}
        </p>
      </PageHeader>

      <Container className="py-[var(--spacing-section)]">
        {current ? (
          <div className="grid gap-12 lg:grid-cols-12">
            {/* Cover treatment */}
            <div className="order-2 lg:order-1 lg:col-span-5">
              <ReportCover
                href={`/reports/${current.slug}`}
                issueLabel={current.issueLabel}
                imageUrl={current.coverUrl}
                className="lg:aspect-auto lg:h-full"
              />
            </div>

            {/* Current edition — actions bottom-aligned to the cover's boundary */}
            <div className="order-1 flex flex-col lg:order-2 lg:col-span-7">
              <Overline>{t("currentEdition")}</Overline>
              <p className="mt-3 text-[0.8125rem] uppercase tracking-[0.18em] text-ink-faint">
                {formatIssueLabel(current)}
              </p>
              <h2 className="h1 mt-3 text-navy-900">{current.title}</h2>
              <p className="mt-6 max-w-xl text-ink-soft">{current.summary}</p>
              <div className="mt-8 flex flex-wrap gap-4 lg:mt-auto lg:pt-8">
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
        ) : (
          <div className="rounded-[var(--radius-blob)] border border-line bg-sand p-8">
            <h2 className="h2 text-navy-900">{t("noCurrent")}</h2>
            <p className="mt-3 max-w-2xl text-[0.9375rem] text-ink-soft">
              {t("noCurrentBody")}
            </p>
          </div>
        )}

        {previous.length > 0 && (
          <div className="mt-20">
            <Overline>{t("previousEditions")}</Overline>
            <ul className="mt-6 flex flex-col border-t border-line">
              {previous.map((report) => (
                <ReportEditionRow
                  key={report.slug}
                  title={report.title}
                  issue={report}
                  href={`/reports/${report.slug}`}
                />
              ))}
            </ul>
          </div>
        )}
      </Container>
    </div>
  );
}