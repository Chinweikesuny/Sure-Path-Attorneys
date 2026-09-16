"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CHART_AXIS, CHART_FONT_FAMILY, CHART_FONT_SIZE, CHART_GRID, FOCUSED_STROKE } from "../chart-theme";
import { formatBucketLabel, formatBucketTooltip, type Granularity } from "@/lib/analytics/ranges";
import { cn } from "@/lib/cn";
import { useId } from "react";

export type TimelineSeries = {
  key: string;
  label: string;
  color: string;
};

export type TimelineProps = {
  data: Record<string, string | number>[];
  series: TimelineSeries[];
  granularity: Granularity;
  height?: number;
  /** Restrained areas under each series line (default true). */
  areas?: boolean;
  /** When set, the tooltip (and stroke) focuses on this single series. */
  focusKey?: string;
  className?: string;
};

type TimelineTooltipEntry = {
  dataKey?: string | number;
  name?: string | number;
  color?: string;
  stroke?: string;
  value?: number | string;
};

function TimelineTooltip({
  active,
  payload,
  label,
  granularity,
}: {
  active?: boolean;
  payload?: TimelineTooltipEntry[];
  label?: string | number;
  granularity: Granularity;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-2 shadow-sm">
      <p className="mb-1 text-[11px] font-medium uppercase tracking-[var(--tracking-overline)] text-ink-faint">
        {formatBucketTooltip(String(label ?? "<bucket>"), granularity)}
      </p>
      <ul className="space-y-0.5">
        {payload.map((entry) => (
          <li key={String(entry.name ?? entry.dataKey)} className="flex items-center justify-between gap-4 text-xs text-ink">
            <span className="flex items-center gap-1.5 text-ink-soft">
              <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: entry.color ?? entry.stroke }} />
              {entry.name}
            </span>
            <span className="font-medium text-navy-900">{entry.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Multi-series timeline (area + line). Uses the Recharts stack with bounded
 * `height`, empty-safe zero series and the brand palette.
 */
export function Timeline({ data, series, granularity, height = 260, areas = true, focusKey, className }: TimelineProps) {
  const gradientId = useId();

  const hasData = data.length > 0;

  return (
    <div className={cn("w-full", className)}>
      {!hasData ? (
        <div
          className="flex items-center justify-center rounded-[var(--radius-blob)] border border-dashed border-line bg-sand/60 text-sm text-ink-faint"
          style={{ height }}
        >
          No activity recorded during this period.
        </div>
      ) : (
        <ResponsiveContainer width="100%" height={height}>
          {areas ? (
            <AreaChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={focusKey ?? series[0]?.color ?? FOCUSED_STROKE} stopOpacity={0.16} />
                  <stop offset="100%" stopColor={focusKey ?? series[0]?.color ?? FOCUSED_STROKE} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke={CHART_GRID} strokeDasharray="3 3" />
              <XAxis
                dataKey="bucket"
                tickFormatter={(value) => formatBucketLabel(String(value), granularity)}
                tick={{ fill: CHART_AXIS, fontSize: CHART_FONT_SIZE, fontFamily: CHART_FONT_FAMILY }}
                axisLine={{ stroke: CHART_GRID }}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: CHART_AXIS, fontSize: CHART_FONT_SIZE, fontFamily: CHART_FONT_FAMILY }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<TimelineTooltip granularity={granularity} />} />
              {series.map((item, index) => {
                const isFocused = focusKey === undefined || focusKey === item.key;
                return (
                  <Area
                    key={item.key}
                    type="monotone"
                    dataKey={item.key}
                    name={item.label}
                    stroke={item.color}
                    strokeWidth={index === 0 ? 2 : 1.75}
                    fill={index === 0 && isFocused ? `url(#${gradientId})` : "transparent"}
                    dot={false}
                    activeDot={{ r: 3, strokeWidth: 1 }}
                    connectNulls
                    strokeOpacity={isFocused ? 1 : 0.14}
                  />
                );
              })}
            </AreaChart>
          ) : (
            <ComposedChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke={CHART_GRID} strokeDasharray="3 3" />
              <XAxis
                dataKey="bucket"
                tickFormatter={(value) => formatBucketLabel(String(value), granularity)}
                tick={{ fill: CHART_AXIS, fontSize: CHART_FONT_SIZE, fontFamily: CHART_FONT_FAMILY }}
                axisLine={{ stroke: CHART_GRID }}
                tickLine={false}
                minTickGap={24}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: CHART_AXIS, fontSize: CHART_FONT_SIZE, fontFamily: CHART_FONT_FAMILY }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip content={<TimelineTooltip granularity={granularity} />} />
              {series.map((item, index) => (
                <Line
                  key={item.key}
                  type="monotone"
                  dataKey={item.key}
                  name={item.label}
                  stroke={item.color}
                  strokeWidth={index === 0 ? 2 : 1.75}
                  dot={false}
                  activeDot={{ r: 3, strokeWidth: 1 }}
                  connectNulls
                />
              ))}
            </ComposedChart>
          )}
        </ResponsiveContainer>
      )}
    </div>
  );
}

/** Small HTML legend row used above charts (matches the brand, not recharts'). */
export function SeriesLegend({ series, colors }: { series: { key: string; label: string }[]; colors: string[] }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
      {series.map((item, index) => (
        <li key={item.key} className="flex items-center gap-1.5 text-xs text-ink-soft">
          <span className="h-1.5 w-4 rounded-full" style={{ backgroundColor: colors[index] }} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}