"use client";

import { useCallback, useEffect, useState } from "react";
import { AdminPageHeader } from "@/components/admin/ui";
import {
  type AnalyticsDashboard,
  type AnalyticsRangeKey,
  ANALYTICS_RANGE_KEYS,
  RANGE_LABELS,
} from "@/lib/analytics";
import { KpiStrip } from "./kpi-strip";
import { Timeline, type TimelineSeries, SeriesLegend } from "./charts/timeline";
import { LiveActivity } from "./live-activity";
import { ReportsSection, EnquiriesSection, CareersSection, NewsletterSection, ContentSection } from "./sections";
import { cn } from "@/lib/cn";

export type DashboardProps = {
  initialData: AnalyticsDashboard;
  initialActivityId?: string | null;
};

const POLL_INTERVAL_MS = 20_000;

export function Dashboard({ initialData, initialActivityId = null }: DashboardProps) {
  const [range, setRange] = useState<AnalyticsRangeKey>(initialData.range);
  const [data, setData] = useState<AnalyticsDashboard>(initialData);
  const [pollError, setPollError] = useState<string | null>(null);

  const fetchDashboard = useCallback(async (r: AnalyticsRangeKey) => {
    try {
      const res = await fetch(`/api/admin/analytics?range=${r}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`${res.status}`);
      const json: AnalyticsDashboard = await res.json();
      setData(json);
      setPollError(null);
    } catch {
      setPollError("Could not refresh dashboard. Retrying on next poll.");
    }
  }, []);

  useEffect(() => {
    const id = setInterval(() => fetchDashboard(range), POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [range, fetchDashboard]);

  const switchRange = (next: AnalyticsRangeKey) => {
    setRange(next);
    void fetchDashboard(next);
  };

  const granularity = data.activity.granularity;

  const activitySeries: TimelineSeries[] = data.activity.series.map((s, index) => ({
    key: s.key,
    label: s.label,
    color: ["#081840", "#A88038", "#46536B", "#8F6B2C", "#122A63"][index % 5],
  }));

  const activityPointData = data.activity.points.map((point) => ({ ...point }));

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <AdminPageHeader
        title="Intelligence dashboard"
        description={`Lead-operations overview · ${RANGE_LABELS[range].full}`}
        action={
          <div className="flex items-center gap-1 rounded-full border border-line bg-sand px-1 py-1">
            {ANALYTICS_RANGE_KEYS.map((key) => (
              <button
                key={key}
                onClick={() => switchRange(key)}
                className={cn(
                  "rounded-full px-3 py-1 text-[11px] font-medium transition-colors",
                  range === key ? "bg-navy-800 text-paper" : "text-ink-faint hover:text-ink-soft",
                )}
              >
                {RANGE_LABELS[key].short}
              </button>
            ))}
          </div>
        }
      />

      {pollError && (
        <div className="rounded-[var(--radius-blob)] border border-gold-500/30 bg-gold-500/10 px-4 py-2 text-xs text-gold-600">
          {pollError}
        </div>
      )}

      <KpiStrip kpis={data.kpis} />

      <section className="rounded-[var(--radius-blob)] border border-line bg-paper p-5">
        <p className="mb-1 text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Website activity</p>
        <p className="mb-4 text-xs text-ink-faint">
          All available lead and publication streams aligned on the selected window ({granularity === "hour" ? "hourly" : "daily"} buckets).
        </p>
        <SeriesLegend series={activitySeries} colors={activitySeries.map((s) => s.color)} />
        <div className="mt-3">
          <Timeline data={activityPointData} series={activitySeries} granularity={granularity} height={280} areas />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {data.reports && <ReportsSection intelligence={data.reports} granularity={granularity} />}
          {data.enquiries && <EnquiriesSection intelligence={data.enquiries} granularity={granularity} />}
          {data.careers && <CareersSection intelligence={data.careers} granularity={granularity} />}
          {data.newsletter && <NewsletterSection intelligence={data.newsletter} granularity={granularity} />}
          {data.content && <ContentSection intelligence={data.content} granularity={granularity} />}
        </div>

        <div className="lg:sticky lg:top-24 lg:h-fit">
          <div className="rounded-[var(--radius-blob)] border border-line bg-paper p-5">
            <LiveActivity
              initialEvents={data.recentActivity}
              initialGeneratedAt={data.generatedAt}
              initialOpenId={initialActivityId}
            />
          </div>
        </div>
      </div>

      <p className="text-xs text-ink-faint">
        Charts and counts reflect real data only — no fabricated metrics. Visualisation is powered by polling the existing lead-operations APIs.
      </p>
    </div>
  );
}