import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import type { Crumb } from "@/components/content/breadcrumb";
import { buildLocalizedMetadata, NOINDEX_ROBOTS } from "@/lib/seo";
import { jobPostingJsonLd, plainTextDescription } from "@/lib/seo/json-ld";
import { JsonLdScript } from "@/components/seo/json-ld-script";
import { getPublishedJob } from "@/lib/queries/careers";
import { ArticleMarkdown } from "@/components/content/article-markdown";
import { PublicApplicationForm } from "@/components/careers/application-form";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string; locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  const job = await getPublishedJob(slug);
  if (!job) return { robots: { ...NOINDEX_ROBOTS }, alternates: { canonical: null } };
  return buildLocalizedMetadata({
    title: job.seoTitle || job.title,
    description: job.seoDescription || job.summary,
    path: `/careers/${job.slug}`,
    locale,
  });
}

const TYPE_KEYS: Record<string, string> = {
  FULL_TIME: "fullTime",
  PART_TIME: "partTime",
  CONTRACT: "contract",
  INTERNSHIP: "internship",
};

export default async function JobPage({ params }: Props) {
  const { slug, locale } = await params;
  const job = await getPublishedJob(slug);
  if (!job) notFound();

  const t = await getTranslations({ locale, namespace: "careers.detail" });
  const jobTypesT = await getTranslations({ locale, namespace: "jobTypes" });

  const crumbs: Crumb[] = [
    { label: t("breadcrumb"), href: "/careers" },
    { label: job.title },
  ];

  const fullDescription = [
    job.summary,
    job.description,
    job.requirements.length > 0
      ? `Requirements:\n${job.requirements.map((item) => `- ${item}`).join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const jobJsonLd = jobPostingJsonLd(
    job.slug,
    {
      title: job.title,
      description: plainTextDescription(fullDescription),
      datePosted: job.publishedAt ? job.publishedAt.toISOString() : undefined,
      identifiers: { department: job.department, location: job.location },
      employmentType: job.type,
    },
    locale,
  );

  return (
    <div>
      <JsonLdScript data={jobJsonLd} />
      <PageHeader
        overline={job.department || t("overline")}
        title={job.title}
        lead={job.summary}
        crumbs={crumbs}
      >
        <p className="text-small text-ink-faint">
          {TYPE_KEYS[job.type] ? jobTypesT(TYPE_KEYS[job.type]) : job.type} · {job.location}
        </p>
      </PageHeader>

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="flex flex-col gap-10 lg:col-span-8">
            <div>
              <ArticleMarkdown source={job.description} />
            </div>

            {job.requirements.length > 0 && (
              <div>
                <Overline>{t("requirementsOverline")}</Overline>
                <ul className="mt-5 flex flex-col gap-3">
                  {job.requirements.map((item) => (
                    <li key={item} className="flex items-baseline gap-3 text-[0.9375rem] text-ink-soft">
                      <span aria-hidden="true" className="h-px w-5 shrink-0 translate-y-[-3px] bg-gold-500" />
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="lg:col-span-4">
            <div className="sticky top-24 border border-line bg-sand p-8">
              <Overline>{t("applyOverline")}</Overline>
              <p className="mt-4 text-[0.9375rem] text-ink-soft">
                {t("applyBody")}
              </p>
              <div className="mt-6">
                <PublicApplicationForm jobId={job.id} jobTitle={job.title} />
              </div>
            </div>
          </div>
        </div>
      </Container>
    </div>
  );
}