import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import { getPublishedJobs } from "@/lib/queries/careers";

const TYPE_KEYS: Record<string, string> = {
  FULL_TIME: "fullTime",
  PART_TIME: "partTime",
  CONTRACT: "contract",
  INTERNSHIP: "internship",
};

/**
 * Homepage careers preview. Lists current openings editorially and links to
 * the full careers area. DB-backed — only shows published vacancies.
 */
export async function Careers() {
  const t = await getTranslations("home.careers");
  const tCommon = await getTranslations("common");
  const tTypes = await getTranslations("jobTypes");
  const jobs = await getPublishedJobs();
  if (jobs.length === 0) return null;

  return (
    <section>
      <Container className="py-[var(--spacing-section)]">
        <div className="mb-12 grid gap-6 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-8">
            <Overline>{t("overline")}</Overline>
            <h2 className="h1 mt-6 text-navy-900">{t("heading")}</h2>
          </div>
          <div className="lg:col-span-4 lg:justify-self-end">
            <p className="max-w-sm text-[0.9375rem] text-ink-soft">
              {t("body")}
            </p>
          </div>
        </div>

        <ul className="flex flex-col border-t border-line">
          {jobs.map((job) => (
            <li
              key={job.slug}
              className="flex flex-col gap-2 border-b border-line py-6 sm:flex-row sm:items-baseline sm:justify-between"
            >
              <div>
                <Link
                  href={`/careers/${job.slug}`}
                  className="h4 text-navy-900 transition-colors hover:text-gold-500"
                >
                  {job.title}
                </Link>
                <p className="mt-1 text-small text-ink-faint">
                  {job.department && `${job.department} · `}
                  {job.location && `${job.location} · `}
                  {TYPE_KEYS[job.type] ? tTypes(TYPE_KEYS[job.type]) : job.type}
                </p>
              </div>
              <Link
                href={`/careers/${job.slug}`}
                className="shrink-0 text-[0.8125rem] font-medium uppercase tracking-[0.14em] text-gold-600 transition-colors hover:text-gold-500"
              >
                {tCommon("viewRole")}
              </Link>
            </li>
          ))}
        </ul>

        <div className="mt-12">
          <Button href="/careers" variant="ghost">
            {tCommon("allCareers")}
          </Button>
        </div>
      </Container>
    </section>
  );
}