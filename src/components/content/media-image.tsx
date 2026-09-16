import Image from "next/image";
import { canUseNextImage } from "@/lib/media/image-src";

type MediaImageProps = {
  src: string;
  alt: string;
  className?: string;
};

/**
 * Editorial cover image renderer.
 *
 * Uses <Image> (optimized, lazy) when the source is same-origin or served from
 * the configured public storage host; falls back to a plain <img> for legacy
 * arbitrary external URLs that are not eligible for the optimizer. The parent
 * must provide a positioned box (e.g. `relative aspect-[16/9]`) because the
 * optimized variant uses `fill`.
 */
export function MediaImage({ src, alt, className }: MediaImageProps) {
  const isSvg = /\.svg(\b|[?#])/i.test(src);
  if (!isSvg && canUseNextImage(src)) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes="(min-width: 768px) 768px, 100vw"
        className={className}
      />
    );
  }

  // Legacy arbitrary external hosts are intentionally not in remotePatterns.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} />;
}