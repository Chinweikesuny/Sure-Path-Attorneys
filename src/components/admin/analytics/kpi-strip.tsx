"use client";

import { cn } from "@/lib/cn";
import { deltaLabel, type KpiMetric } from "@/lib/analytics";
import type { ReactNode } from "react";

export type KpiStripProps = {
  kpis: KpiMetric[];
};

function DeltaBadge({ changePct }: { changePct: number | null }) {
  const label = deltaLabel(changePct);
  if (label === null) {
    return (
      <span className="inline-flex items-center rounded-full bg-sand-deep px-2 py-0.5 text-[11px] font-medium text-ink-faint">
        no prior data to compare
      </span>
    );
  }
  const positive = changePct !== null && changePct > 0;
  const negative = changePct !== null && changePct < 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
        positive && "bg-navy-800 text-paper",
        negative && "bg-gold-50 text-navy-900",
        !positive && !negative && "bg-sand-deep text-ink-soft",
      )}
    >
      {positive ? "▲" : negative ? "▼" : "·"} {label}
    </span>
  );
}

function KpiCell({ metric }: { metric: KpiMetric }) {
  return (
    <div className="rounded-[var(--radius-blob)] border border-line bg-paper p-5">
      <p className="text-xs font-medium uppercase tracking-[var(--tracking-overline)] text-ink-faint">{metric.label}</p>
      <p className="mt-3 font-serif text-3xl text-navy-900 tabular-nums">{metric.value.toLocaleString("en-GB")}</p>
      <div className="mt-2 flex items-center gap-2">
        <DeltaBadge changePct={metric.changePct} />
      </div>
      {metric.hint && <p className="mt-2 text-xs text-ink-faint">{metric.hint}</p>}
    </div>
  );
}

export function KpiStrip({ kpis }: KpiStripProps): ReactNode {
  if (kpis.length === 0) return null;
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
      {kpis.map((metric) => (
        <KpiCell key={metric.key} metric={metric} />
      ))}
    </div>
  );
}