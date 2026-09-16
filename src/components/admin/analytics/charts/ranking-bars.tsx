"use client";

import { cn } from "@/lib/cn";
import { CHART_PALETTE } from "../chart-theme";

export type RankingItem = { key: string; label: string; value: number };

export type RankingBarsProps = {
  items: RankingItem[];
  emptyLabel?: string;
  /** Prefix injected into the bar (e.g. a report title is long, so its chip
   *  sits above the bar rather than inside it). */
  className?: string;
};

/**
 * Horizontal bar rankings (top reports, applications by vacancy, articles by
 * category/tag). Pure HTML/SVG bars — no extra chart runtime — scaled to the
 * maximum value so a single download renders as an honest, full-width mark.
 * Zero-value rows are omitted: the empty state reports the absence honestly.
 */
export function RankingBars({ items, emptyLabel = "No records during this period.", className }: RankingBarsProps) {
  if (items.length === 0) {
    return <p className="text-sm text-ink-faint">{emptyLabel}</p>;
  }

  const max = Math.max(...items.map((item) => item.value));

  return (
    <ul className={cn("space-y-3.5", className)}>
      {items.map((item, index) => {
        const pct = max > 0 ? Math.round((item.value / max) * 100) : 0;
        const color = CHART_PALETTE[index % CHART_PALETTE.length];
        return (
          <li key={item.key}>
            <div className="mb-1 flex items-baseline justify-between gap-3">
              <span className="truncate text-[13px] text-ink">{item.label}</span>
              <span className="shrink-0 text-xs font-medium tabular-nums text-navy-900">{item.value}</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-sand-deep" role="img" aria-label={`${item.label}: ${item.value}`}>
              <div
                className="h-full rounded-full"
                style={{ width: `${pct}%`, backgroundColor: color }}
                title={`${item.label}: ${item.value}`}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}