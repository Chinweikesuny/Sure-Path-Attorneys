import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

type Variant = "index" | "compact";

/** The minimal practice-area shape the editorial list renders. */
type PracticeAreaListArea = {
  slug: string;
  name: string;
  summary: string;
};

type PracticeAreaListProps = {
  areas: PracticeAreaListArea[];
  variant?: Variant;
  className?: string;
};

/**
 * Editorial practice-area index. Rendered as an asymmetric list of large
 * typographic names with subtle dividers and a hover reveal — not a grid of
 * identical cards. Reused for both the homepage and the practice-areas index.
 */
export function PracticeAreaList({
  areas,
  variant = "index",
  className,
}: PracticeAreaListProps) {
  const showSummary = variant === "index";
  return (
    <div className={cn("flex flex-col", className)}>
      {areas.map((area, index) => (
        <Link
          key={area.slug}
          href={`/practice-areas/${area.slug}`}
          className={cn(
            "group relative grid items-center gap-x-6 gap-y-2 border-t border-line py-6 transition-colors last:border-b sm:py-7",
            variant === "index" && "lg:grid-cols-12",
          )}
        >
          {/* Number */}
          <span aria-hidden="true" className="overline text-gold-600 lg:col-span-2">
            {String(index + 1).padStart(2, "0")}
          </span>

          {/* Name + summary */}
          <div className={cn(variant === "index" && "lg:col-span-8")}>
            <h3 className="h3 text-navy-900 transition-colors group-hover:text-navy-700">
              {area.name}
            </h3>
            {showSummary && (
              <p className="mt-2 max-w-xl text-[0.9375rem] text-ink-soft">
                {area.summary}
              </p>
            )}
          </div>

          {/* Arrow */}
          <span
            aria-hidden="true"
            className={cn(
              "hidden justify-self-end font-serif text-2xl text-gold-600 opacity-0 transition-all duration-[var(--duration-base)] group-hover:translate-x-1 group-hover:opacity-100",
              variant === "index" ? "lg:col-span-2 lg:block" : "sm:block",
            )}
          >
            →</span>
        </Link>
      ))}
    </div>
  );
}
