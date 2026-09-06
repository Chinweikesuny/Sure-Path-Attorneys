import Link from "next/link";
import Image from "next/image";
import { cn } from "@/lib/cn";
import { siteConfig } from "@/lib/site";

type BrandProps = {
  className?: string;
  /** Firm name for the wordmark's accessible label; defaults to site config. */
  name?: string;
};

/**
 * Brand mark for the firm (header/footer). The logo asset is served from the
 * public directory and optimised by `next/image`.
 */
export function Brand({ className, name }: BrandProps) {
  const label = name || siteConfig.name;
  return (
    <Link
      href="/"
      aria-label={`${label} — home`}
      className={cn("group inline-flex items-center", className)}
    >
      <Image
        src="/logo.png"
        alt={label}
        width={48}
        height={48}
        className="h-12 w-auto object-contain"
      />
    </Link>
  );
}
