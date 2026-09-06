import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { buildMetadata } from "@/lib/seo";
import { LEGAL_PAGES, legalPageHref, type LegalPageDefinition } from "@/lib/legal/definitions";

export const dynamic = "force-dynamic";

export function generateStaticParams() {
  return Object.values(LEGAL_PAGES).map((page) => ({ slug: page.slug }));
}

type LegalPageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: LegalPageProps): Promise<Metadata> {
  const { slug } = await params;
  const page = LEGAL_PAGES[slug as LegalPageDefinition["slug"]];
  if (!page) return { robots: { index: false, follow: true } };
  return buildMetadata({
    title: page.title,
    description: page.description,
    path: legalPageHref(page.slug),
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
  const { slug } = await params;
  const page = LEGAL_PAGES[slug as LegalPageDefinition["slug"]];
  if (!page) notFound();

  return (
    <div>
      <PageHeader
        overline="Legal"
        title={page.title}
        lead={page.description}
      >
        <p className="text-small text-ink-faint">
          Last reviewed as a placeholder — the firm&rsquo;s final statement is
          pending approval and will be published here before launch.
        </p>
      </PageHeader>
      <Container className="py-[var(--spacing-section)]">
        <div className="max-w-4xl">
          {page.sections.map((section) => (
            <LegalSection key={section.heading} heading={section.heading} body={section.body} />
          ))}
        </div>
      </Container>
    </div>
  );
}