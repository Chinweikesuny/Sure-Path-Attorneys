import Link from "next/link";
import { cn } from "@/lib/cn";
import { siteConfig } from "@/lib/site";

type BrandProps = {
  onDark?: boolean;
  className?: string;
  /** Firm name for the wordmark's accessible label; defaults to site config. */
  name?: string;
};

/**
 * Text-based wordmark for the firm. A logo asset can replace this later via
 * the admin theme settings; a monogram keeps the identity recognisable now.
 * The accessible name is passed down so the header/footer reflect live site
 * settings while staying bundle-safe for the client header.
 */
export function Brand({ onDark = false, className, name }: BrandProps) {
  const label = name || siteConfig.name;
  return (
    <Link
      href="/"
      aria-label={`${label} — home`}
      className={cn("group inline-flex items-center", className)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.png"
        alt={label}
        width={48}
        height={48}
        className="h-12 w-auto object-contain"
      />
    </Link>
  );
}
