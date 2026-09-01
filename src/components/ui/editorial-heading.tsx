import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Overline } from "./overline";

type EditorialHeadingProps = {
  overline?: string;
  title: ReactNode;
  lead?: ReactNode;
  as?: "h1" | "h2" | "h3";
  onDark?: boolean;
  align?: "left" | "center";
  className?: string;
  leadWidth?: "default" | "narrow";
  children?: ReactNode;
};

/**
 * Standard editorial section header: fine-gold overline, large serif heading
 * and an optional lead paragraph. Keeps the page's typographic rhythm and
 * hierarchy consistent without duplicating markup across sections.
 */
export function EditorialHeading({
  overline,
  title,
  lead,
  as: HeadingTag = "h2",
  onDark = false,
  align = "left",
  className,
  leadWidth = "default",
  children,
}: EditorialHeadingProps) {
  const centered = align === "center";
  return (
    <div
      className={cn(
        "flex flex-col gap-6",
        centered && "items-center text-center",
        className,
      )}
    >
      {overline ? (
        <Overline onDark={onDark} className={cn(centered && "justify-center")}>
          {overline}
        </Overline>
      ) : null}

      <HeadingTag
        className={cn(
          "h2",
          HeadingTag === "h3" && "h3",
          onDark ? "text-paper" : "text-navy-900",
        )}
      >
        {title}
      </HeadingTag>

      {lead ? (
        <p
          className={cn(
            "lead max-w-[68ch]",
            onDark ? "text-paper/70" : "text-ink-soft",
            centered && "mx-auto",
            leadWidth === "narrow" && "max-w-[46ch]",
          )}
        >
          {lead}
        </p>
      ) : null}

      {children}
    </div>
  );
}
