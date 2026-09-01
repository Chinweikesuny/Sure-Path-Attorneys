import type { ElementType, ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "paper" | "sand" | "navy";

type SectionProps = {
  as?: ElementType;
  children: ReactNode;
  className?: string;
  /** Background tone of the section. */
  tone?: Tone;
  /** Control vertical rhythm (default uses the full section scale). */
  size?: "default" | "compact" | "flush";
  id?: string;
};

const toneClasses: Record<Tone, string> = {
  paper: "bg-paper text-ink",
  sand: "bg-sand text-ink",
  navy: "bg-navy-800 text-paper",
};

type SectionSize = NonNullable<SectionProps["size"]>;

const sizeClasses: Record<SectionSize, string> = {
  default: "py-[var(--spacing-section)]",
  compact: "py-[var(--spacing-section-sm)]",
  flush: "py-0",
};

/**
 * Vertical section establishing consistent rhythm and background tone across
 * the page. Semantic container; heading levels are the caller's responsibility.
 */
export function Section({
  as: Tag = "section",
  children,
  className,
  tone = "paper",
  size = "default",
  id,
}: SectionProps) {
  return (
    <Tag id={id} className={cn(toneClasses[tone], sizeClasses[size], className)}>
      {children}
    </Tag>
  );
}
