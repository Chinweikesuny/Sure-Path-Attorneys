import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Container } from "@/components/ui/container";
import { Breadcrumb, type Crumb } from "@/components/content/breadcrumb";
import { buildMetadata } from "@/lib/seo";
import { insights, getInsight } from "@/content/insights";

type Props = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return insights.map((insight) => ({ slug: insight.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const insight = getInsight(slug);
  if (!insight) return {};
  return buildMetadata({
    title: insight.title,
    description: insight.excerpt,
    path: `/insights/${insight.slug}`,
    type: "article",
    publishedTime: insight.date,
    authors: [insight.author],
  });
}

export default async function ArticlePage({ params }: Props) {
  const { slug } = await params;
  const insight = getInsight(slug);
  if (!insight) notFound();

  const crumbs: Crumb[] = [
    { label: "Insights", href: "/insights" },
    { label: insight.category, href: `/insights/category/${insight.category}` },
    { label: "Article" },
  ];

  return (
    <div>
      <Container className="pt-[clamp(3rem,7vw,5.5rem)] pb-[var(--spacing-section)]">
        <Breadcrumb items={[{ label: "Home", href: "/" }, ...crumbs]} className="mb-8" />

        <article className="mx-auto max-w-3xl">
          <header>
            <div className="flex flex-wrap items-center gap-3 text-small text-ink-faint">
              <span className="overline text-gold-600">{insight.category}</span>
              <span aria-hidden="true">·</span>
              <time dateTime={insight.date}>{insight.date}</time>
              <span aria-hidden="true">·</span>
              <span>{insight.readingTime}</span>
            </div>
            <h1 className="h1 mt-5 text-navy-900">{insight.title}</h1>
            <p className="mt-5 text-small text-ink-faint">
              {insight.author} · {insight.authorRole}
            </p>
          </header>

          <div className="prose-editorial mt-12">
            {insight.body.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>

          {insight.tags.length > 0 && (
            <div className="mt-12 flex flex-wrap gap-2 border-t border-line pt-6">
              {insight.tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-[var(--radius-blob)] bg-sand px-3 py-1 text-small text-ink-soft"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </article>
      </Container>
    </div>
  );
}
