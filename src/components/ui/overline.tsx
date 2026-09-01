import type { ElementType, ReactNode } from "react";
import { cn } from "@/lib/cn";

type OverlineProps = {
  children: ReactNode;
  className?: string;
  as?: ElementType;
  /** Renders on a dark (navy) background → light text & gold tone. */
  onDark?: boolean;
  /** Omits the leading gold rule for contexts where the rule is redundant. */
  noRule?: boolean;
};

/**
 * Editorial eyebrow / overline: a small letter-spaced label with a fine gold
 * rule. Used to introduce every major section for an institutional, editorial
 * rhythm.
 */
export function Overline({
  children,
  className,
  as: Tag = "span",
  onDark = false,
  noRule = false,
}: OverlineProps) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      {!noRule && <span className={cn("gold-rule", onDark && "bg-gold-400")} aria-hidden="true" />}
      <Tag
        className={cn(
          "overline",
          onDark ? "text-gold-300" : "text-gold-600",
        )}
      >
        {children}
      </Tag>
    </span>
  );
}
