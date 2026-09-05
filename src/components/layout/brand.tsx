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
      className={cn("group inline-flex items-center", className)}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/logo.png"
        alt={siteConfig.name}
        width={48}
        height={48}
        className="h-12 w-auto object-contain"
      />
    </Link>
  );
}
