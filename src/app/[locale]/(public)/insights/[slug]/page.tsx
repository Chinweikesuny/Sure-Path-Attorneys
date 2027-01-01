import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { Container } from "@/components/ui/container";
import { Breadcrumb, type Crumb } from "@/components/content/breadcrumb";
import { buildLocalizedMetadata, NOINDEX_ROBOTS } from "@/lib/seo";
import { articleJsonLd } from "@/lib/seo/json-ld";
import { JsonLdScript } from "@/components/seo/json-ld-script";
import { ArticleMarkdown } from "@/components/content/article-markdown";
import { InsightCard } from "@/components/content/insight-card";
import { MediaImage } from "@/components/content/media-image";
import {
  getPublishedArticle,
  getPublishedCategories,
  getRelatedArticles,
} from "@/lib/queries/insights";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string; locale: string }> };

function formatDate(date: Date | string | null): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, locale } = await params;
  const article = await getPublishedArticle(slug);
  if (!article) return { robots: { ...NOINDEX_ROBOTS }, alternates: { canonical: null } };
  return buildLocalizedMetadata({
    title: article.seoTitle ?? article.title,
    description: article.seoDescription ?? article.excerpt,
    path: `/insights/${article.slug}`,
    type: "article",
    publishedTime: article.publishedAt ? article.publishedAt.toISOString() : undefined,
    modifiedTime: article.updatedAt ? article.updatedAt.toISOString() : undefined,
    authors: [article.author.name],
    ogImage: article.coverUrl,
    locale,
  });
}

export default async function ArticlePage({ params }: Props) {
  const { slug, locale } = await params;
  const t = await getTranslations({ locale, namespace: "insights" });
  const tCommon = await getTranslations({ locale, namespace: "common" });
  const article = await getPublishedArticle(slug);
  if (!article) notFound();

  const [categories, related] = await Promise.all([
    getPublishedCategories(),
    getRelatedArticles(article),
  ]);

  const crumbs: Crumb[] = [
    { label: t("page.overline"), href: "/insights" },
    { label: article.category.name, href: `/insights/category/${article.category.slug}` },
    { label: t("detail.articleBreadcrumb") },
  ];

  const jsonLd = articleJsonLd(
    article.slug,
    {
      title: article.title,
      description: article.excerpt,
      image: article.coverUrl,
      authorName: article.author.name,
      datePublished: article.publishedAt ? article.publishedAt.toISOString() : undefined,
      dateModified: article.updatedAt ? article.updatedAt.toISOString() : undefined,
    },
    locale,
  );

  return (
    <div>
      <Container className="pt-[clamp(3rem,7vw,5.5rem)] pb-[var(--spacing-section)]">
        <Breadcrumb items={[{ label: tCommon("breadcrumbHome"), href: "/" }, ...crumbs]} className="mb-8" />

        <article className="mx-auto max-w-3xl">
          <header>
            <div className="flex flex-wrap items-center gap-3 text-small text-ink-faint">
              <Link
                href={`/insights/category/${article.category.slug}`}
                className="overline text-gold-600 transition-colors hover:text-gold-700"
              >
                {article.category.name}
              </Link>
              <span aria-hidden="true">·</span>
              <time dateTime={article.publishedAt ? article.publishedAt.toISOString() : undefined}>
                {formatDate(article.publishedAt)}
              </time>
              <span aria-hidden="true">·</span>
              <span>{article.author.name}</span>
            </div>
            <h1 className="h1 mt-5 text-navy-900">{article.title}</h1>
            <p className="mt-5 text-small text-ink-faint">
              {article.author.name}
              {article.author.position && article.author.position !== article.author.name
                ? ` · ${article.author.position}`
                : ""}
            </p>
          </header>

          {article.coverUrl && (
            <div className="relative mt-8 aspect-[16/9] w-full overflow-hidden rounded-[var(--radius-blob)]">
              <MediaImage
                src={article.coverUrl}
                alt={article.coverAlt ?? article.title}
                className="object-cover"
              />
            </div>
          )}

          <div className="mt-12">
            <ArticleMarkdown source={article.body} />
          </div>

          {article.tags.length > 0 && (
            <div className="mt-12 flex flex-wrap gap-2 border-t border-line pt-6">
              {article.tags.map((tag) => (
                <span
                  key={tag.id}
                  className="rounded-[var(--radius-blob)] bg-sand px-3 py-1 text-small text-ink-soft"
                >
                  {tag.name}
                </span>
              ))}
            </div>
          )}
        </article>

        {related.length > 0 && (
          <section className="mx-auto mt-20 max-w-3xl border-t border-line pt-12" aria-label={t("detail.relatedAria")}>
            <h2 className="overline text-gold-600">{t("detail.relatedHeading")}</h2>
            <div className="mt-8 space-y-10">
              {related.map((article) => (
                <InsightCard key={article.slug} article={article} />
              ))}
            </div>
          </section>
        )}

        {categories.length > 1 && (
          <nav aria-label={t("detail.browseAria")} className="mx-auto mt-20 max-w-3xl">
            <h2 className="text-small font-medium uppercase tracking-[var(--tracking-overline)] text-ink-soft">
              {t("detail.browseTopics")}
            </h2>
            <div className="mt-4 flex flex-wrap gap-3">
              {categories.map((category) => (
                <Link
                  key={category.slug}
                  href={`/insights/category/${category.slug}`}
                  className="rounded-[var(--radius-blob)] border border-line px-4 py-2 text-[0.8125rem] font-medium uppercase tracking-[0.12em] text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
                >
                  {category.name}
                </Link>
              ))}
            </div>
          </nav>
        )}
      </Container>

      <JsonLdScript data={jsonLd} />
    </div>
  );
}