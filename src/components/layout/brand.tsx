import Link from "next/link";
import { cn } from "@/lib/cn";
import { siteConfig } from "@/lib/site";

type BrandProps = {
  onDark?: boolean;
  className?: string;
};

/**
 * Text-based wordmark for the firm. A logo asset can replace this later via
 * the admin theme settings; a monogram keeps the identity recognisable now.
 */
export function Brand({ onDark = false, className }: BrandProps) {
  return (
    <Link
      href="/"
      aria-label={`${siteConfig.name} — home`}
      className={cn("group inline-flex items-center gap-3", className)}
    >
      <span
        aria-hidden="true"
        className="flex h-9 w-9 items-center justify-center border border-current font-serif text-lg leading-none"
      >
        <span className={onDark ? "text-gold-300" : "text-gold-600"}>S</span>
      </span>
      <span className="flex flex-col leading-none">
        <span
          className={cn(
            "font-serif text-lg font-medium tracking-tight",
            onDark ? "text-paper" : "text-navy-800",
          )}
        >
          Sure Path
        </span>
        <span
          className={cn(
            "mt-1 text-[0.625rem] font-medium uppercase tracking-[0.24em]",
            onDark ? "text-paper/60" : "text-ink-faint",
          )}
        >
          Attorneys
        </span>
      </span>
    </Link>
  );
}
