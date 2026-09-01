import type { ElementType, ReactNode } from "react";
import { cn } from "@/lib/cn";

type ContainerProps = {
  as?: ElementType;
  children: ReactNode;
  className?: string;
  /** Constrain content inside a centred column (used within wide sections). */
  size?: "default" | "narrow" | "wide";
};

/**
 * Page-width wrapper enforcing the global gutter and maximum content width.
 * `size="narrow"` yields an editorial reading measure (~68ch) for long-form text.
 */
export function Container({
  as: Tag = "div",
  children,
  className,
  size = "default",
}: ContainerProps) {
  return (
    <Tag
      className={cn(
        "mx-auto w-full",
        "px-[var(--gutter)]",
        size === "default" && "max-w-[var(--container-width)]",
        size === "wide" && "max-w-[92rem]",
        size === "narrow" && "max-w-[46rem]",
        className,
      )}
    >
      {children}
    </Tag>
  );
}
