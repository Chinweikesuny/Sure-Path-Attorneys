import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { buildLocalizedMetadata, NOINDEX_ROBOTS } from "@/lib/seo";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import type { Crumb } from "@/components/content/breadcrumb";
import { getPublishedPracticeArea } from "@/lib/queries/practice-areas";

type Props = { params: Promise<{ slug: string; locale: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  const area = await getPublishedPracticeArea(slug);
  if (!area) return { robots: { ...NOINDEX_ROBOTS }, alternates: { canonical: null } };
  return buildLocalizedMetadata({
    title: area.seoTitle ?? area.name,
    description: area.seoDescription ?? area.summary,
    path: `/practice-areas/${area.slug}`,
    locale,
  });
}

export default async function PracticeAreaPage({ params }: Props) {
  const { slug, locale } = await params;
  const t = await getTranslations({ locale, namespace: "practiceAreas.detail" });
  const area = await getPublishedPracticeArea(slug);
  if (!area) notFound();

  const crumbs: Crumb[] = [
    { label: t("breadcrumb"), href: "/practice-areas" },
    { label: area.name },
  ];

  return (
    <div>
      <PageHeader
        overline={t("overline")}
        title={area.name}
        lead={area.summary}
        crumbs={crumbs}
      />

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="prose-editorial lg:col-span-7">
            <p className="lead">{area.description}</p>
            <h2 id="approach">{t("approachHeading")}</h2>
            <p>{area.approach}</p>
          </div>

          <div className="lg:col-span-5">
            <div className="border border-line bg-sand p-8">
              <Overline>{t("servicesOverline")}</Overline>
              <ul className="mt-6 flex flex-col gap-3">
                {area.services.map((service) => (
                  <li
                    key={service}
                    className="flex items-baseline gap-3 text-[0.9375rem] text-navy-900"
                  >
                    <span aria-hidden="true" className="h-px w-5 shrink-0 translate-y-[-3px] bg-gold-500" />
                    {service}
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-8">
              <Button href="/contact" variant="outline" className="w-full">
                {t("cta")}
              </Button>
            </div>
          </div>
        </div>
      </Container>
    </div>
  );
}