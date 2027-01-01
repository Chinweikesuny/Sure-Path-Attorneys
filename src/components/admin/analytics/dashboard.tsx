"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { AdminPageHeader } from "@/components/admin/ui";
import {
  type AnalyticsDashboard,
  type AnalyticsRangeKey,
  ANALYTICS_RANGE_KEYS,
  RANGE_LABELS,
  type LegalOperationsIntelligence,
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

function LegalOperationsSection({
  intelligence,
}: {
  intelligence: LegalOperationsIntelligence;
}) {
  const metrics = [
    { key: "mattersOpened", label: "Matters opened", value: intelligence.mattersOpened },
    { key: "tasksPerformed", label: "Tasks performed", value: intelligence.tasksPerformed },
    { key: "diaryEventsPerformed", label: "Diary engagements performed", value: intelligence.diaryEventsPerformed },
  ].filter((metric) => metric.value !== null);
  const series: TimelineSeries[] = [
    ...(intelligence.mattersOpened !== null ? [{ key: "mattersOpened", label: "Matters opened", color: "#081840" }] : []),
    ...(intelligence.tasksPerformed !== null ? [{ key: "tasksPerformed", label: "Tasks performed", color: "#A88038" }] : []),
    ...(intelligence.diaryEventsPerformed !== null ? [{ key: "diaryEventsPerformed", label: "Diary engagements performed", color: "#46536B" }] : []),
  ];
  const statusTotal = intelligence.matterStatusDistribution.reduce((total, point) => total + point.count, 0);

  return (
    <section className="space-y-5 rounded-[var(--radius-blob)] border border-line bg-paper p-5 sm:p-6" aria-label="Legal operations analytics">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-gold-700">Firm performance</p>
          <h2 className="mt-1 font-serif text-2xl text-navy-900">Matters &amp; performed work</h2>
          <p className="mt-1 text-xs text-ink-faint">Operational activity for the selected period, scoped to your matter access.</p>
        </div>
        <Link href="/admin/legal-operations/matters" className="text-xs font-semibold text-navy-800 underline decoration-gold-500 underline-offset-4 hover:text-gold-700">
          Matter register →
        </Link>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {intelligence.activeMatters !== null && (
          <div className="rounded-xl border border-navy-900/10 bg-navy-900 px-4 py-4 text-white">
            <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-white/60">Active matters</p>
            <p className="mt-2 font-serif text-3xl">{intelligence.activeMatters.toLocaleString("en-NG")}</p>
            <p className="mt-1 text-[10px] text-white/55">Open or in progress</p>
          </div>
        )}
        {intelligence.mattersClosed !== null && (
          <div className="rounded-xl border border-line bg-white px-4 py-4">
            <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-ink-faint">Matters closed</p>
            <p className="mt-2 font-serif text-3xl text-navy-900">{intelligence.mattersClosed.toLocaleString("en-NG")}</p>
            <p className="mt-1 text-[10px] text-ink-faint">In selected period</p>
          </div>
        )}
        {metrics.map((metric) => (
          <div key={metric.key} className="rounded-xl border border-line bg-white px-4 py-4">
            <p className="text-[9px] font-semibold uppercase tracking-[0.15em] text-ink-faint">{metric.label}</p>
            <p className="mt-2 font-serif text-3xl text-navy-900">{metric.value!.toLocaleString("en-NG")}</p>
            <p className="mt-1 text-[10px] text-ink-faint">In selected period</p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 rounded-xl border border-line/80 bg-white p-4">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-[0.15em] text-ink-faint">Operational activity</p>
          <p className="mb-3 text-xs text-ink-faint">
            New matters and work recorded as performed · {intelligence.granularity === "hour" ? "hourly" : "daily"}
          </p>
          <Timeline
            data={intelligence.trend}
            series={series}
            granularity={intelligence.granularity}
            height={245}
            areas={false}
          />
        </div>

        {intelligence.matterStatusDistribution.length > 0 && (
          <div className="rounded-xl border border-line/80 bg-white p-4">
            <p className="text-[10px] font-semibold uppercase tracking-[0.15em] text-ink-faint">Matter portfolio</p>
            <p className="mt-1 font-serif text-lg text-navy-900">Current status</p>
            <ul className="mt-4 space-y-3">
              {intelligence.matterStatusDistribution.map((point) => (
                <li key={point.status}>
                  <div className="mb-1 flex justify-between gap-3 text-xs">
                    <span className="text-ink-soft">{point.status.replaceAll("_", " ").toLowerCase().replace(/\b\w/g, (letter) => letter.toUpperCase())}</span>
                    <span className="font-semibold text-navy-900">{point.count.toLocaleString("en-NG")}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-sand">
                    <div className="h-full rounded-full bg-gold-500" style={{ width: `${statusTotal ? (point.count / statusTotal) * 100 : 0}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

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
  const hasWebsiteAnalytics = Boolean(
    data.reports || data.enquiries || data.careers || data.newsletter || data.content,
  );

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <AdminPageHeader
        title="Intelligence dashboard"
        description={`${hasWebsiteAnalytics ? "Lead and publication operations" : "Legal operations"} · ${RANGE_LABELS[range].full}`}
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

      {data.kpis.length > 0 && <KpiStrip kpis={data.kpis} />}

      {data.legalOperations && <LegalOperationsSection intelligence={data.legalOperations} />}

      {hasWebsiteAnalytics && (
        <>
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

            {data.recentActivity.length > 0 && (
              <div className="lg:sticky lg:top-24 lg:h-fit">
                <div className="rounded-[var(--radius-blob)] border border-line bg-paper p-5">
                  <LiveActivity
                    initialEvents={data.recentActivity}
                    initialGeneratedAt={data.generatedAt}
                    initialOpenId={initialActivityId}
                  />
                </div>
              </div>
            )}
          </div>
        </>
      )}

      <p className="text-xs text-ink-faint">
        Charts and counts reflect real, permission-scoped operational records — no fabricated metrics.
      </p>
    </div>
  );
}