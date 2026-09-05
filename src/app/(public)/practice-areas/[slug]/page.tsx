import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { Overline } from "@/components/ui/overline";
import { Button } from "@/components/ui/button";
import type { Crumb } from "@/components/content/breadcrumb";
import { buildMetadata } from "@/lib/seo";
import { getPublishedPracticeArea } from "@/lib/queries/practice-areas";

type Props = { params: Promise<{ slug: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const area = await getPublishedPracticeArea(slug);
  if (!area) return {};
  return buildMetadata({
    title: area.seoTitle ?? area.name,
    description: area.seoDescription ?? area.summary,
    path: `/practice-areas/${area.slug}`,
  });
}

export default async function PracticeAreaPage({ params }: Props) {
  const { slug } = await params;
  const area = await getPublishedPracticeArea(slug);
  if (!area) notFound();

  const crumbs: Crumb[] = [
    { label: "Practice Areas", href: "/practice-areas" },
    { label: area.name },
  ];

  return (
    <div>
      <PageHeader
        overline="Practice Area"
        title={area.name}
        lead={area.summary}
        crumbs={crumbs}
      />

      <Container className="py-[var(--spacing-section)]">
        <div className="grid gap-12 lg:grid-cols-12">
          <div className="prose-editorial lg:col-span-7">
            <p className="lead">{area.description}</p>
            <h2 id="approach">Our approach</h2>
            <p>{area.approach}</p>
          </div>

          <div className="lg:col-span-5">
            <div className="border border-line bg-sand p-8">
              <Overline>Services within this area</Overline>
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
                Discuss this area with us
              </Button>
            </div>
          </div>
        </div>
      </Container>
    </div>
  );
}
