import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { buildLocalizedMetadata } from "@/lib/seo";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { LEGAL_PAGES, legalPageHref, type LegalPageDefinition } from "@/lib/legal/definitions";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return Object.values(LEGAL_PAGES).map((page) => ({ slug: page.slug }));
}

type LegalPageProps = { params: Promise<{ slug: string; locale: string }> };

export async function generateMetadata({ params }: LegalPageProps): Promise<Metadata> {
  const { slug, locale } = await params;
  const page = LEGAL_PAGES[slug as LegalPageDefinition["slug"]];
  if (!page) return { robots: { index: false, follow: true } };
  const tDefs = await getTranslations({ locale, namespace: "legalDefinitions" });
  return buildLocalizedMetadata({
    title: tDefs(`${page.slug}.title`),
    description: tDefs(`${page.slug}.description`),
    path: legalPageHref(page.slug),
    locale,
    noindex: true,
  });
}

function LegalSection({ heading, body }: { heading: string; body: readonly string[] }) {
  return (
    <section className="border-b border-line py-8 last:border-b-0">
      <h2 className="h3 text-navy-900">{heading}</h2>
      {body.map((paragraph) => (
        <p key={paragraph} className="mt-4 max-w-2xl text-[0.9375rem] leading-relaxed text-ink-soft">
          {paragraph}
        </p>
      ))}
    </section>
  );
}

export default async function LegalPage({ params }: LegalPageProps) {
  const { slug, locale } = await params;
  const page = LEGAL_PAGES[slug as LegalPageDefinition["slug"]];
  if (!page) notFound();

  const t = await getTranslations({ locale, namespace: "legal" });
  const tDefs = await getTranslations({ locale, namespace: "legalDefinitions" });

  const sections = [
    { heading: tDefs(`${page.slug}.section1Heading`), body: [tDefs(`${page.slug}.section1Body`)] },
    { heading: tDefs(`${page.slug}.section2Heading`), body: [tDefs(`${page.slug}.section2Body`)] },
  ];

  return (
    <div>
      <PageHeader
        overline={t("overline")}
        title={tDefs(`${page.slug}.title`)}
        lead={tDefs(`${page.slug}.description`)}
      >
        <p className="text-small text-ink-faint">
          {t("pendingBody")}
        </p>
      </PageHeader>
      <Container className="py-[var(--spacing-section)]">
        <div className="max-w-4xl">
          {sections.map((section) => (
            <LegalSection key={section.heading} heading={section.heading} body={section.body} />
          ))}
        </div>
      </Container>
    </div>
  );
}