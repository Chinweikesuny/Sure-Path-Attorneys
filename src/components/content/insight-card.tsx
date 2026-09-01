import Link from "next/link";
import { cn } from "@/lib/cn";
import type { Insight } from "@/content/insights";

type InsightCardProps = {
  insight: Insight;
  className?: string;
  /** Feature layout for the lead editorial article. */
  featured?: boolean;
};

/**
 * Editorial insight preview. Layered as a publication rather than a card grid:
 * category overline, large serif title, excerpt, and compact author/date/reading
 * metadata.
 */
export function InsightCard({ insight, className, featured = false }: InsightCardProps) {
  return (
    <article
      className={cn(
        "flex flex-col border-t border-line pt-6",
        featured && "lg:max-w-3xl",
        className,
      )}
    >
      <div className="flex items-center gap-3 text-small text-ink-faint">
        <span className="overline text-gold-600">{insight.category}</span>
        <span aria-hidden="true" className="text-ink-faint/50">·</span>
        <time dateTime={insight.date}>{insight.date}</time>
        <span aria-hidden="true" className="text-ink-faint/50">·</span>
        <span>{insight.readingTime}</span>
      </div>

      <h3
        className={cn(
          "mt-4 text-navy-900",
          featured ? "h1" : "h3",
        )}
      >
        <Link
          href={`/insights/${insight.slug}`}
          className="transition-colors hover:text-gold-600"
        >
          {insight.title}
        </Link>
      </h3>

      {insight.excerpt ? (
        <p
          className={cn(
            "mt-3 text-ink-soft",
            featured ? "lead max-w-2xl" : "text-[0.9375rem]",
          )}
        >
          {insight.excerpt}
        </p>
      ) : null}

      <p className="mt-5 text-small text-ink-faint">
        {insight.author} · {insight.authorRole}
      </p>
    </article>
  );
}
