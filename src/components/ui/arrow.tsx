import { cn } from "@/lib/cn";

type ArrowProps = {
  className?: string;
};

/**
 * Directional affordance used where a CTA navigates to a report/detail page.
 * Renders a single decorative glyph so nibbling arrows stay consistent
 * everywhere (buttons, edition rows). Rely on the surrounding group for any
 * hover movement.
 */
export function Arrow({ className }: ArrowProps) {
  return (
    <span aria-hidden="true" className={cn("inline-block transition-transform duration-[var(--duration-fast)]", className)}>
      →
    </span>
  );
}