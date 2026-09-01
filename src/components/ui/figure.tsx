import Image, { type ImageProps } from "next/image";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Ratio = "wide" | "portrait" | "square" | "auto" | "editorial";

type FigureProps = {
  src: ImageProps["src"];
  alt: string;
  ratio?: Ratio;
  className?: string;
  imgClassName?: string;
  /** Optional caption rendered beneath the image. */
  caption?: ReactNode;
  sizes?: string;
  priority?: boolean;
  fill?: boolean;
  width?: number;
  height?: number;
};

const ratioClasses: Record<Ratio, string> = {
  editorial: "aspect-[4/5] md:aspect-[5/6]",
  wide: "aspect-[16/9]",
  portrait: "aspect-[3/4]",
  square: "aspect-square",
  auto: "aspect-auto",
};

/**
 * Image treatment: a cropped, muted editorial frame. Images are rendered
 * through the Next `<Image>` optimiser. When `fill` is used the parent must
 * provide a positioned containing block.
 */
export function Figure({
  src,
  alt,
  ratio = "editorial",
  className,
  imgClassName,
  caption,
  sizes = "(min-width: 768px) 50vw, 100vw",
  priority = false,
  fill = false,
  width,
  height,
}: FigureProps) {
  return (
    <figure className={cn("overflow-hidden bg-sand", className)}>
      <div className={cn("relative w-full", ratioClasses[ratio])}>
        {fill ? (
          <Image
            src={src}
            alt={alt}
            fill
            sizes={sizes}
            priority={priority}
            className={cn("object-cover", imgClassName)}
          />
        ) : (
          <Image
            src={src}
            alt={alt}
            width={width}
            height={height}
            sizes={sizes}
            priority={priority}
            className={cn("h-full w-full object-cover", imgClassName)}
          />
        )}
      </div>
      {caption ? (
        <figcaption className="mt-4 text-small text-ink-faint">{caption}</figcaption>
      ) : null}
    </figure>
  );
}
