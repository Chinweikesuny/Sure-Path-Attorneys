"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { DONUT_COLORS } from "../chart-theme";
import { cn } from "@/lib/cn";

export type DonutPoint = { label: string; value: number };

export type DonutProps = {
  data: DonutPoint[];
  size?: number;
  centerLabel?: string;
  centerHint?: string;
  className?: string;
};

function DonutTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { name?: string | number; value?: number | string; payload?: DonutPoint }[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const entry = payload[0];
  const label = String(entry.name ?? entry.payload?.label ?? "");
  const value = entry.value ?? entry.payload?.value ?? 0;
  return (
    <div className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-2 text-xs shadow-sm">
      <span className="text-ink-soft">{label}</span>
      <span className="ml-2 font-medium text-navy-900">{value}</span>
    </div>
  );
}

/**
 * Restrained donut for status distribution. Renders an honest empty state when
 * there is nothing to show; the center carries the total.
 */
export function Donut({ data, size = 168, centerLabel = "Total", className }: DonutProps) {
  const total = data.reduce((sum, point) => sum + point.value, 0);
  const visible = data.length > 0;

  return (
    <div className={cn("flex items-center gap-6", className)}>
      <div className="relative shrink-0" style={{ width: size, height: size }}>
        {visible ? (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Tooltip content={<DonutTooltip />} />
              <Pie
                data={data.map((point) => ({ ...point, label: point.label }))}
                dataKey="value"
                nameKey="label"
                innerRadius={size / 2 - 26}
                outerRadius={size / 2 - 4}
                paddingAngle={2}
                strokeWidth={0}
                startAngle={90}
                endAngle={-270}
              >
                {data.map((point, index) => (
                  <Cell key={point.label} fill={DONUT_COLORS[index % DONUT_COLORS.length]} />
                ))}
              </Pie>
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-full border border-dashed border-line text-xs text-ink-faint">
            —
          </div>
        )}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <p className="font-serif text-2xl text-navy-900">{total}</p>
          <p className="mt-0.5 text-[11px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">{centerLabel}</p>
        </div>
      </div>

      <ul className="min-w-0 flex-1 space-y-1.5">
        {data.length === 0 ? (
          <li className="text-xs text-ink-faint">No records yet.</li>
        ) : (
          data.map((point, index) => (
            <li key={point.label} className="flex items-center justify-between gap-3 text-xs">
              <span className="flex min-w-0 items-center gap-2 text-ink-soft">
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: DONUT_COLORS[index % DONUT_COLORS.length] }} />
                <span className="truncate">{point.label}</span>
              </span>
              <span className="shrink-0 font-medium text-navy-900">{point.value}</span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}