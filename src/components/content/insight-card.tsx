import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { MediaImage } from "@/components/content/media-image";
import type { ArticlePublic } from "@/lib/queries/insights";

type InsightCardProps = {
  article: ArticlePublic;
  className?: string;
  featured?: boolean;
};

function formatDate(date: Date | string | null): string {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

export function InsightCard({ article, className, featured = false }: InsightCardProps) {
  return (
    <article
      className={cn(
        "group flex flex-col border-t border-line pt-7",
        featured && "lg:max-w-4xl",
        className,
      )}
    >
      {article.coverUrl && (
        <Link href={`/insights/${article.slug}`} className="relative mb-7 block aspect-[16/9] w-full overflow-hidden rounded-[var(--radius-blob)] bg-sand-deep" aria-label={article.title} tabIndex={-1}>
          <MediaImage src={article.coverUrl} alt={article.coverAlt ?? ""} className="object-cover transition-transform duration-[900ms] ease-out group-hover:scale-[1.015]" />
        </Link>
      )}

      <div className="flex flex-wrap items-center gap-3 text-small text-ink-faint">
        <Link
          href={`/insights/category/${article.category.slug}`}
          className="overline text-gold-600 transition-colors hover:text-gold-700"
        >
          {article.category.name}
        </Link>
        <span aria-hidden="true" className="h-3 w-px bg-line" />
        <time dateTime={article.publishedAt ? new Date(article.publishedAt).toISOString() : undefined}>
          {formatDate(article.publishedAt)}
        </time>
      </div>

      <h3 className={cn("mt-5 text-navy-900", featured ? "h1 max-w-3xl" : "h3")}>
        <Link
          href={`/insights/${article.slug}`}
          className="transition-colors hover:text-gold-700"
        >
          {article.title}
        </Link>
      </h3>

      {article.excerpt ? (
        <p className={cn("mt-4 text-ink-soft", featured ? "max-w-2xl text-[1.02rem] leading-relaxed" : "text-[0.96rem] leading-relaxed")}>
          {article.excerpt}
        </p>
      ) : null}

      <p className="mt-6 text-small text-ink-faint">
        {article.author.name}
        {article.author.position && article.author.position !== article.author.name
          ? `, ${article.author.position}`
          : ""}
      </p>
    </article>
  );
}
