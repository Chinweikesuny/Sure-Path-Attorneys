import Image from "next/image";
import { cn } from "@/lib/cn";
import { siteConfig } from "@/lib/site";
import { LOGO_DEFAULT_SRC } from "@/lib/site-settings-constants";
import { Link } from "@/i18n/navigation";

type BrandProps = {
  className?: string;
  /** Firm name for the wordmark's accessible label; defaults to site config. */
  name?: string;
  /** Custom logo URL from site settings; falls back to the bundled /logo.png. */
  logoSrc?: string;
};

/**
 * Brand mark for the firm (header/footer). The logo asset is served from the
 * public directory (or an admin-set media-library override) and optimised by
 * `next/image`.
 */
export function Brand({ className, name, logoSrc }: BrandProps) {
  const label = name || siteConfig.name;
  return (
    <Link
      href="/"
      aria-label={`${label} — home`}
      className={cn("group inline-flex items-center", className)}
    >
      <Image
        src={logoSrc || LOGO_DEFAULT_SRC}
        alt={label}
        width={48}
        height={48}
        className="h-12 w-auto object-contain"
      />
    </Link>
  );
}
