import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "navy" | "gold" | "success" | "warning" | "danger";

const tones: Record<Tone, string> = {
  neutral: "bg-sand-deep text-ink-soft",
  navy: "bg-navy-800/5 text-navy-800",
  gold: "bg-gold-500/10 text-gold-600",
  success: "bg-emerald-600/10 text-emerald-700",
  warning: "bg-amber-500/10 text-amber-700",
  danger: "bg-red-600/10 text-red-700",
};

/** Small status/metadata chip used across admin lists and headers. */
export function AdminBadge({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-[var(--radius-blob)] px-2 py-0.5 text-xs font-medium",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}