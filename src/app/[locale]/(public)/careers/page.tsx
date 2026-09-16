import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Link } from "@/i18n/navigation";
import { buildLocalizedMetadata } from "@/lib/seo";
import { getPublishedJobs } from "@/lib/queries/careers";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  return buildLocalizedMetadata({
    title: t("careersTitle"),
    description: t("careersDescription"),
    path: "/careers",
    locale,
  });
}

const TYPE_KEYS: Record<string, string> = {
  FULL_TIME: "fullTime",
  PART_TIME: "partTime",
  CONTRACT: "contract",
  INTERNSHIP: "internship",
};

export default async function CareersPage({ params }: Props) {
  const { locale } = await params;
  const jobs = await getPublishedJobs();

  const t = await getTranslations({ locale, namespace: "careers.page" });
  const commonT = await getTranslations({ locale, namespace: "common" });
  const jobTypesT = await getTranslations({ locale, namespace: "jobTypes" });

  return (
    <div>
      <PageHeader
        overline={t("overline")}
        title={t("heading")}
        lead={t("lead")}
      />

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <Overline>{t("whyJoinOverline")}</Overline>
            <h2 className="h1 mt-4 text-navy-900">{t("whyJoinHeading")}</h2>
            <p className="mt-5 text-[0.9375rem] text-ink-soft">
              {t("whyJoinBody")}
            </p>
          </div>

          <div className="lg:col-span-8">
            <Overline>{t("openPositions")}</Overline>
            {jobs.length === 0 ? (
              <p className="mt-6 text-[0.9375rem] text-ink-soft">
                {t("empty")}
              </p>
            ) : (
              <ul className="mt-6 flex flex-col border-t border-line">
                {jobs.map((job) => (
                  <li
                    key={job.slug}
                    className="flex flex-col gap-3 border-b border-line py-7 sm:flex-row sm:items-baseline sm:justify-between"
                  >
                    <div>
                      <Link
                        href={`/careers/${job.slug}`}
                        className="h3 text-navy-900 transition-colors hover:text-gold-600"
                      >
                        {job.title}
                      </Link>
                      <p className="mt-2 text-small text-ink-faint">
                        {job.department && `${job.department} · `}
                        {job.location && `${job.location} · `}
                        {TYPE_KEYS[job.type] ? jobTypesT(TYPE_KEYS[job.type]) : job.type}
                      </p>
                    </div>
                    <Link
                      href={`/careers/${job.slug}`}
                      className="shrink-0 text-[0.8125rem] font-medium uppercase tracking-[0.14em] text-gold-600 hover:text-gold-500"
                    >
                      {commonT("viewRole")}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Container>
    </div>
  );
}