import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { Arrow } from "@/components/ui/arrow";
import { ReportEditionRow } from "@/components/content/report-edition-row";
import { buildLocalizedMetadata } from "@/lib/seo";
import { getCurrentReport, getPreviousReports } from "@/lib/queries/reports";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return buildLocalizedMetadata({
    title: t("reportsTitle"),
    description: t("reportsDescription"),
    path: "/reports/archive",
    locale,
  });
}

export default async function ArchivePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "reports" });
  const [current, previous] = await Promise.all([
    getCurrentReport(),
    getPreviousReports(),
  ]);

  return (
    <div>
      <PageHeader
        overline={t("archive.overline")}
        title={t("archive.heading")}
        lead={t("archive.lead")}
        crumbs={[{ label: t("detail.reportBreadcrumb"), href: "/reports" }, { label: t("archive.breadcrumb") }]}
      />

      <Container className="py-[var(--spacing-section)]">
        {/* Current edition pinned first */}
        {current && (
          <div className="border border-line bg-sand p-8">
            <Overline>{t("archive.currentEdition")}</Overline>
            <h2 className="h2 mt-4 text-navy-900">{current.title}</h2>
            <p className="mt-3 max-w-2xl text-[0.9375rem] text-ink-soft">
              {current.summary}
            </p>
            <div className="mt-8">
              <Button
                href={`/reports/${current.slug}`}
                variant="gold"
                size="md"
                className="group"
              >
                {t("archive.readReport")}
                <Arrow className="group-hover:translate-x-1" />
              </Button>
            </div>
          </div>
        )}

        <div className="mt-14">
          <Overline>{t("archive.previousEditions")}</Overline>
          <ul className="mt-6 flex flex-col border-t border-line">
            {previous.length === 0 ? (
              <li className="border-b border-line py-6 text-[0.9375rem] text-ink-faint">
                {t("archive.empty")}
              </li>
            ) : (
              previous.map((report) => (
                <ReportEditionRow
                  key={report.slug}
                  title={report.title}
                  issue={report}
                  href={`/reports/${report.slug}`}
                />
              ))
            )}
          </ul>
        </div>
      </Container>
    </div>
  );
}