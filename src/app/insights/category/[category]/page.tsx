import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { InsightCard } from "@/components/content/insight-card";
import { buildMetadata } from "@/lib/seo";
import { insightCategories, getInsightsByCategory } from "@/content/insights";

type Props = { params: Promise<{ category: string }> };

export function generateStaticParams() {
  return insightCategories.map((category) => ({ category }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category } = await params;
  if (!insightCategories.includes(category as (typeof insightCategories)[number])) return {};
  return buildMetadata({
    title: `${category} Insights`,
    description: `Insights on ${category.toLowerCase()} from Sure Path Attorneys.`,
    path: `/insights/category/${category}`,
  });
}

export default async function CategoryPage({ params }: Props) {
  const { category } = await params;
  if (!insightCategories.includes(category as (typeof insightCategories)[number])) notFound();

  const list = getInsightsByCategory(category);

  return (
    <div>
      <PageHeader
        overline="Insights"
        title={`${category}`}
        lead={`Commentary across ${category.toLowerCase()} matters.`}
        crumbs={[{ label: "Insights", href: "/insights" }, { label: category }]}
      />

      <Container className="py-[var(--spacing-section)]">
        <div className="flex flex-col gap-10">
          {list.map((insight, index) => (
            <InsightCard key={insight.slug} insight={insight} featured={index === 0} />
          ))}
        </div>
      </Container>
    </div>
  );
}
