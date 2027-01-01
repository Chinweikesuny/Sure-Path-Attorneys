import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { PageHeader } from "@/components/content/page-header";
import { Container } from "@/components/ui/container";
import { InsightCard } from "@/components/content/insight-card";
import { buildLocalizedMetadata, NOINDEX_ROBOTS } from "@/lib/seo";
import { getArticlesByCategory } from "@/lib/queries/insights";

type Props = { params: Promise<{ category: string; locale: string }> };

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { category, locale } = await params;
  const t = await getTranslations({ locale, namespace: "seo" });
  const { category: found } = await getArticlesByCategory(category);
  if (!found) return { robots: { ...NOINDEX_ROBOTS }, alternates: { canonical: null } };
  return buildLocalizedMetadata({
    title: t("categoryInsightsTitle", { name: found.name }),
    description: t("categoryInsightsDescription", { name: found.name.toLowerCase() }),
    path: `/insights/category/${found.slug}`,
    locale,
  });
}

export default async function CategoryPage({ params }: Props) {
  const { category, locale } = await params;
  const t = await getTranslations({ locale, namespace: "insights" });
  const { category: found, articles } = await getArticlesByCategory(category);
  if (!found) notFound();

  return (
    <div>
      <PageHeader
        overline={t("category.overline")}
        title={found.name}
        lead={t("category.heading", { name: found.name.toLowerCase() })}
        crumbs={[{ label: t("category.overline"), href: "/insights" }, { label: found.name }]}
      />

      <Container className="py-[var(--spacing-section)]">
        {articles.length === 0 ? (
          <p className="text-ink-soft">
            {t("category.empty")}
          </p>
        ) : (
          <div className="flex flex-col gap-10">
            {articles.map((article, index) => (
              <InsightCard key={article.slug} article={article} featured={index === 0} />
            ))}
          </div>
        )}
      </Container>
    </div>
  );
}