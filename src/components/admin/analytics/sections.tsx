"use client";

import { useState } from "react";
import { AdminCard } from "@/components/admin/ui";
import { Timeline, type TimelineSeries } from "./charts/timeline";
import { Donut } from "./charts/donut";
import { RankingBars, type RankingItem } from "./charts/ranking-bars";
import { CHART_PALETTE } from "./chart-theme";
import { statusLabel, ENQUIRY_STATUS_LABELS, APPLICATION_STATUS_LABELS, CAMPAIGN_STATUS_LABELS } from "./status-labels";
import type {
  ReportIntelligence,
  EnquiryIntelligence,
  CareerIntelligence,
  NewsletterIntelligence,
  ContentIntelligence,
} from "@/lib/analytics";

/* ── Reports ---------------------------------------------------------------- */

function ReportDrilldown({
  intelligence,
  granularity,
}: {
  intelligence: ReportIntelligence;
  granularity: "hour" | "day";
}) {
  const [selected, setSelected] = useState<string | null>(null);

  const reportOptions = intelligence.performance.map((r) => ({ id: r.id, title: r.title }));

  const overall: TimelineSeries[] = [{ key: "downloads", label: "All downloads", color: CHART_PALETTE[0] }];
  const drilldown: TimelineSeries[] = selected
    ? [{ key: `r-${selected}`, label: reportOptions.find((r) => r.id === selected)?.title ?? "Selected", color: CHART_PALETTE[1] }]
    : overall;

  const drillSeriesPoints = selected
    ? intelligence.perReportTrend
        .find((trend) => trend.reportId === selected)
        ?.points.map((p) => ({ bucket: p.bucket, [`r-${selected}`]: p.value })) ?? []
    : intelligence.trend.map((p) => ({ bucket: p.bucket, downloads: p.value }));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor="report-drilldown" className="text-xs text-ink-faint">Select a report:</label>
        <select
          id="report-drilldown"
          value={selected ?? ""}
          onChange={(event) => setSelected(event.target.value || null)}
          className="rounded-[var(--radius-blob)] border border-line bg-sand px-2.5 py-1.5 text-xs text-ink"
        >
          <option value="">All reports</option>
          {reportOptions.map((report) => (
            <option key={report.id} value={report.id}>{report.title}</option>
          ))}
        </select>
      </div>

      <Timeline data={drillSeriesPoints} series={drilldown} granularity={granularity} height={240} />

      {reportOptions.length > 0 && (
        <RankingBars
          items={intelligence.performance.map((r): RankingItem => ({
            key: r.id,
            label: r.title,
            value: r.downloads,
          }))}
          emptyLabel="No download activity during this period."
        />
      )}
    </div>
  );
}

export function ReportsSection({ intelligence, granularity }: { intelligence: ReportIntelligence; granularity: "hour" | "day" }) {
  return (
    <AdminCard title="Report downloads" description="Total lead volume across all published reports and per-report drill-down.">
      <div className="grid gap-5 lg:grid-cols-3 mb-6">
        <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
          <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Total downloads</p>
          <p className="mt-2 font-serif text-2xl text-navy-900">{intelligence.downloads}</p>
        </div>
        <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
          <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Unique lead emails</p>
          <p className="mt-2 font-serif text-2xl text-navy-900">{intelligence.uniqueEmails}</p>
        </div>
        <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
          <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">Latest download</p>
          <p className="mt-2 text-sm font-medium text-navy-900">
            {intelligence.latestDownloadAt ? new Date(intelligence.latestDownloadAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "—"}
          </p>
        </div>
      </div>
      <ReportDrilldown intelligence={intelligence} granularity={granularity} />
    </AdminCard>
  );
}

/* ── Enquiries -------------------------------------------------------------- */

export function EnquiriesSection({ intelligence, granularity }: { intelligence: EnquiryIntelligence; granularity: "hour" | "day" }) {
  const donutData = intelligence.statusDistribution.map((s) => ({ label: statusLabel(ENQUIRY_STATUS_LABELS, s.status), value: s.count }));
  const trendSeries: { key: string; label: string; color: string }[] = [{ key: "value", label: "Enquiries", color: CHART_PALETTE[0] }];
  const trendPoints = intelligence.trend.map((p) => ({ bucket: p.bucket, value: p.value }));

  return (
    <AdminCard title="Enquiries" description="Triage volume, status distribution and recent incoming messages.">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5">
          <div className="grid grid-cols-3 gap-4">
            <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
              <p className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Total</p>
              <p className="mt-1 font-serif text-xl text-navy-900">{intelligence.total}</p>
            </div>
            <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
              <p className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Open</p>
              <p className="mt-1 font-serif text-xl text-navy-900">{intelligence.open}</p>
            </div>
            <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
              <p className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Resolved</p>
              <p className="mt-1 font-serif text-xl text-navy-900">{intelligence.resolved}</p>
            </div>
          </div>
          <Donut data={donutData} size={150} centerLabel="Statuses" />
        </div>

        <div className="space-y-4">
          <Timeline data={trendPoints} series={trendSeries} granularity={granularity} height={220} areas={false} />
          <div>
            <p className="mb-2 text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Recent enquiries</p>
            {intelligence.recent.length === 0 ? (
              <p className="text-xs text-ink-faint">No recent enquiries during this period.</p>
            ) : (
              <ul className="space-y-1.5">
                {intelligence.recent.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 rounded-[var(--radius-blob)] border border-line bg-sand/50 px-3 py-2 text-xs">
                    <span className="min-w-0 flex-1 truncate text-ink-soft">{item.subject ?? "No subject"}</span>
                    <span className="shrink-0 rounded-full bg-sand-deep px-2 py-0.5 text-[10px] font-medium text-ink-soft">
                      {statusLabel(ENQUIRY_STATUS_LABELS, item.status)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </AdminCard>
  );
}

/* ── Careers ---------------------------------------------------------------- */

export function CareersSection({ intelligence, granularity }: { intelligence: CareerIntelligence; granularity: "hour" | "day" }) {
  const trendPoints = intelligence.trend.map((p) => ({ bucket: p.bucket, value: p.value }));
  const trendSeries: { key: string; label: string; color: string }[] = [{ key: "value", label: "Applications", color: CHART_PALETTE[0] }];
  const donutData = intelligence.statusDistribution.map((s) => ({ label: statusLabel(APPLICATION_STATUS_LABELS, s.status), value: s.count }));

  return (
    <AdminCard title="Career applications" description={`Applicant pipeline — ${intelligence.activeVacancies} active vacancies.`}>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
              <p className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Total in window</p>
              <p className="mt-1 font-serif text-xl text-navy-900">{intelligence.total}</p>
            </div>
            <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
              <p className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Active vacancies</p>
              <p className="mt-1 font-serif text-xl text-navy-900">{intelligence.activeVacancies}</p>
            </div>
          </div>
          <Donut data={donutData} size={150} centerLabel="By status" />
          {intelligence.recent.length > 0 && (
            <div>
              <p className="mb-2 text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Recent applicants</p>
              <ul className="space-y-1.5">
                {intelligence.recent.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 rounded-[var(--radius-blob)] border border-line bg-sand/50 px-3 py-2 text-xs">
                    <span className="truncate text-ink-soft">{item.jobTitle}</span>
                    <span className="shrink-0 rounded-full bg-sand-deep px-2 py-0.5 text-[10px] font-medium text-ink-soft">
                      {statusLabel(APPLICATION_STATUS_LABELS, item.status)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <Timeline data={trendPoints} series={trendSeries} granularity={granularity} height={200} areas={false} />
          <div>
            <p className="mb-2 text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Applications by vacancy</p>
            <RankingBars
              items={intelligence.byJob.map((j) => ({ key: j.id, label: j.title, value: j.applications }))}
              emptyLabel="No applications recorded during this period."
            />
          </div>
        </div>
      </div>
    </AdminCard>
  );
}

/* ── Newsletter -------------------------------------------------------------- */

export function NewsletterSection({ intelligence, granularity }: { intelligence: NewsletterIntelligence; granularity: "hour" | "day" }) {
  const donutData = intelligence.statusDistribution.map((s) => ({ label: statusLabel(CAMPAIGN_STATUS_LABELS, s.status) + " (subscribers)", value: s.count }));
  const trendPoints = intelligence.trend.map((p) => ({ bucket: p.bucket, value: p.value }));
  const trendSeries: { key: string; label: string; color: string }[] = [{ key: "value", label: "New subscribers", color: CHART_PALETTE[0] }];

  return (
    <AdminCard title="Newsletter" description="Subscriber growth and campaign dispatches.">
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
              <p className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Total</p>
              <p className="mt-1 font-serif text-xl text-navy-900">{intelligence.total}</p>
            </div>
            <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
              <p className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Confirmed</p>
              <p className="mt-1 font-serif text-xl text-navy-900">{intelligence.confirmed}</p>
            </div>
            <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
              <p className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Pending</p>
              <p className="mt-1 font-serif text-xl text-navy-900">{intelligence.pending}</p>
            </div>
            <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
              <p className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Unsubscribed</p>
              <p className="mt-1 font-serif text-xl text-navy-900">{intelligence.unsubscribed}</p>
            </div>
          </div>
          <Donut data={donutData} size={140} centerLabel="Subscribers" />
        </div>

        <div className="space-y-4">
          <Timeline data={trendPoints} series={trendSeries} granularity={granularity} height={200} areas={false} />
          <div>
            <p className="mb-2 text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Campaign summary</p>
            <div className="grid grid-cols-4 gap-3">
              {[
                { label: "Drafts", value: intelligence.campaigns.drafts },
                { label: "Sending", value: intelligence.campaigns.sending },
                { label: "Sent", value: intelligence.campaigns.sent },
                { label: "Failed", value: intelligence.campaigns.failed },
              ].map((item) => (
                <div key={item.label} className="rounded-[var(--radius-blob)] border border-line bg-sand/50 px-3 py-2 text-center">
                  <p className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">{item.label}</p>
                  <p className="mt-0.5 text-sm font-medium text-navy-900">{item.value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <p className="mb-2 text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Delivery totals</p>
            <p className="text-sm text-ink-soft">
              <span className="font-medium text-navy-900">{intelligence.campaigns.recipientsDelivered}</span> delivered
              {" · "}
              <span className="font-medium text-navy-900">{intelligence.campaigns.recipientsFailed}</span> failed
            </p>
          </div>
          <div>
            <p className="mb-2 text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Recent campaigns</p>
            {intelligence.recentCampaigns.length === 0 ? (
              <p className="text-xs text-ink-faint">No campaigns recorded.</p>
            ) : (
              <ul className="space-y-1.5">
                {intelligence.recentCampaigns.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-3 rounded-[var(--radius-blob)] border border-line bg-sand/50 px-3 py-2 text-xs">
                    <span className="min-w-0 flex-1 truncate text-ink-soft">{c.title}</span>
                    <span className="shrink-0 rounded-full bg-sand-deep px-2 py-0.5 text-[10px] font-medium text-ink-soft">
                      {statusLabel(CAMPAIGN_STATUS_LABELS, c.status)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </AdminCard>
  );
}

/* ── Content ---------------------------------------------------------------- */

export function ContentSection({ intelligence, granularity }: { intelligence: ContentIntelligence; granularity: "hour" | "day" }) {
  const trendPoints = intelligence.trend.map((p) => ({ bucket: p.bucket, value: p.value }));
  const trendSeries: { key: string; label: string; color: string }[] = [{ key: "value", label: "Publications", color: CHART_PALETTE[0] }];

  const categoryItems: RankingItem[] = intelligence.byCategory.map((c) => ({ key: c.id, label: c.name, value: c.published }));
  const tagItems: RankingItem[] = intelligence.byTag.map((t) => ({ key: t.id, label: t.name, value: t.published }));

  return (
    <AdminCard title="Content" description="Insights and reports published in the selected window.">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
              <p className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Insights</p>
              <p className="mt-1 font-serif text-xl text-navy-900">{intelligence.insightsPublished}</p>
            </div>
            <div className="rounded-[var(--radius-blob)] border border-line bg-sand/60 p-4 text-center">
              <p className="text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Reports</p>
              <p className="mt-1 font-serif text-xl text-navy-900">{intelligence.reportsPublished}</p>
            </div>
          </div>

          <Timeline data={trendPoints} series={trendSeries} granularity={granularity} height={200} areas={false} />
        </div>

        <div className="space-y-5">
          <RankingBars items={categoryItems} emptyLabel="No categorised content in this window." />
          {tagItems.length > 0 && (
            <div>
              <p className="mb-2 text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">By tag</p>
              <div className="flex flex-wrap gap-1.5">
                {tagItems.map((tag, i) => (
                  <span
                    key={tag.key}
                    className="inline-flex items-center gap-1 rounded-full border border-line bg-sand/60 px-2 py-0.5 text-[10px] font-medium text-ink-soft"
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: CHART_PALETTE[i % CHART_PALETTE.length] }} />
                    {tag.label} ({tag.value})
                  </span>
                ))}
              </div>
            </div>
          )}

          {intelligence.reports.length > 0 && (
            <div>
              <p className="mb-2 text-[10px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">Published reports</p>
              <ul className="space-y-1.5">
                {intelligence.reports.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 rounded-[var(--radius-blob)] border border-line bg-sand/50 px-3 py-2 text-xs">
                    <span className="min-w-0 flex-1 truncate text-ink-soft">{r.title}</span>
                    <time className="shrink-0 tabular-nums text-[10px] text-ink-faint" dateTime={r.publishedAt}>
                      {new Date(r.publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                    </time>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </AdminCard>
  );
}