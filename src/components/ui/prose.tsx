import type { ElementType, ReactNode } from "react";
import { cn } from "@/lib/cn";

type ProseProps = {
  as?: ElementType;
  children: ReactNode;
  className?: string;
  onDark?: boolean;
};

/**
 * Long-form editorial prose container. Provides refined typography for rich
 * text (article bodies, legal analysis). Semantic HTML authored by callers
 * (or later a rich-text renderer) is styled consistently here, including
 * tables, blockquotes, lists and headings. Uses lazy-loading placeholders
 * where attributes are absent rather than assuming any structure.
 */
export function Prose({ as: Tag = "div", children, className, onDark = false }: ProseProps) {
  return (
    <Tag
      className={cn(
        "prose-editorial max-w-none text-[1.0625rem] leading-[1.75]",
        onDark ? "text-paper/80" : "text-ink",
        className,
      )}
    >
      {children}
    </Tag>
  );
}
