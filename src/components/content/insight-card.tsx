import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { MediaImage } from "@/components/content/media-image";
import type { ArticlePublic } from "@/lib/queries/insights";

type InsightCardProps = {
  article: ArticlePublic;
  className?: string;
  /** Feature layout for the lead editorial article. */
  featured?: boolean;
};

function formatDate(date: Date | string | null): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(d);
}

/**
 * Editorial article preview (DB-backed). Layered as a publication rather than a
 * card grid: category overline, large serif title, excerpt, and compact
 * author/date metadata. Links to the public reading page.
 */
export function InsightCard({ article, className, featured = false }: InsightCardProps) {
  return (
    <article
      className={cn(
        "flex flex-col border-t border-line pt-6",
        featured && "lg:max-w-3xl",
        className,
      )}
    >
      {article.coverUrl && (
        <div className="relative mb-6 aspect-[16/9] w-full overflow-hidden rounded-[var(--radius-blob)]">
          <MediaImage src={article.coverUrl} alt={article.coverAlt ?? ""} className="object-cover" />
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 text-small text-ink-faint">
        <Link
          href={`/insights/category/${article.category.slug}`}
          className="overline text-gold-600 transition-colors hover:text-gold-700"
        >
          {article.category.name}
        </Link>
        <span aria-hidden="true" className="text-ink-faint/50">·</span>
        <time dateTime={article.publishedAt ? new Date(article.publishedAt).toISOString() : undefined}>
          {formatDate(article.publishedAt)}
        </time>
      </div>

      <h3 className={cn("mt-4 text-navy-900", featured ? "h1" : "h3")}>
        <Link
          href={`/insights/${article.slug}`}
          className="transition-colors hover:text-gold-600"
        >
          {article.title}
        </Link>
      </h3>

      {article.excerpt ? (
        <p className={cn("mt-3 text-ink-soft", featured ? "lead max-w-2xl" : "text-[0.9375rem]")}>
          {article.excerpt}
        </p>
      ) : null}

      <p className="mt-5 text-small text-ink-faint">
        {article.author.name}
        {article.author.position && article.author.position !== article.author.name
          ? ` · ${article.author.position}`
          : ""}
      </p>
    </article>
  );
}