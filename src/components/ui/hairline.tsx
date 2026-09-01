import { cn } from "@/lib/cn";

type HairlineProps = {
  className?: string;
  /** Renders a light rule for dark (navy) backgrounds. */
  onDark?: boolean;
};

/**
 * Fine 1px structural divider. Defaults to a low-contrast navy-tinted rule
 * that suits an editorial, minimal layout.
 */
export function Hairline({ className, onDark = false }: HairlineProps) {
  return (
    <hr
      aria-hidden="true"
      className={cn(
        "border-0 h-px w-full",
        onDark ? "bg-[var(--color-line-on-dark)]" : "bg-[var(--color-line)]",
        className,
      )}
    />
  );
}
