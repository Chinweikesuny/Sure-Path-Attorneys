import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { MediaImage } from "@/components/content/media-image";

type ReportCoverProps = {
  /** When provided the cover artwork becomes an independent link to the report. */
  href?: string;
  /** Accessible name for the cover link — the artwork carries no text. */
  ariaLabel?: string;
  /** Edition label used to derive a default accessible link name. */
  issueLabel?: string;
  imageUrl?: string | null;
  imageAlt?: string;
  /** Image-only hero variant for the report detail page. */
  hero?: boolean;
  className?: string;
};

/**
 * Shared Monthly Report cover surface: the cover artwork and nothing else.
 * No section labels, edition metadata, text or legibility gradients are
 * overlaid on the image — the cover is deliberately kept purely visual.
 * Portrait (4:5) by default; layouts that want the cover to share the title
 * block's vertical boundary pass `className="lg:aspect-auto lg:h-full"` so the
 * rendered height follows the grid row rather than the artwork. When `href` is
 * provided the artwork becomes one independent link (a sibling of any page
 * title/CTA links, never nested). `hero` renders the same artwork as the detail
 * page's reading header image.
 */
export function ReportCover({
  href,
  ariaLabel,
  issueLabel,
  imageUrl,
  imageAlt = "",
  hero = false,
  className,
}: ReportCoverProps) {
  if (hero) {
    return (
      <div className={cn("relative aspect-[4/5] w-full overflow-hidden rounded-[var(--radius-blob)] sm:aspect-[16/9]", className)}>
        {imageUrl && <MediaImage src={imageUrl} alt={imageAlt} className="object-cover" />}
      </div>
    );
  }

  const artwork = imageUrl ? (
    <MediaImage src={imageUrl} alt={imageAlt} className="object-cover" />
  ) : (
    <>
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-navy-900 via-navy-800 to-navy-950"
      />
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1 bg-gold-500" />
    </>
  );

  return (
    <div className={cn("relative aspect-[4/5] overflow-hidden bg-navy-800", className)}>
      {href ? (
        <Link href={href} aria-label={ariaLabel ?? `Read ${issueLabel} report`} className="block h-full w-full">
          {artwork}
        </Link>
      ) : (
        artwork
      )}
    </div>
  );
}