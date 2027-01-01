import type { AnalyticsRangeKey } from "./ranges";

/**
 * Analytics DTOs (phase 21+ — visual intelligence dashboard).
 *
 * Everything crossing the admin→client boundary is a deliberately shaped,
 * fully-serialisable DTO: ISO strings for instants, plain numbers for counts,
 * no Prisma models, no BigInt, no `Date`, no PII beyond what the requesting
 * role already holds (report leads, enquiry subjects) and never private
 * documents. See `service.ts` for the aggregation source of truth.
 */

export type StatusPoint = { status: string; count: number };

export type TimeSeriesPoint = { bucket: string; value: number };

export type KpiMetric = {
  key: string;
  label: string;
  value: number;
  /** Equivalent previous-window count (null when the domain has no history). */
  previous: number | null;
  /** Signed percentage vs `previous`; null when no valid basis exists. */
  changePct: number | null;
  hint?: string;
};

// ---- Website activity (multi-series timeline) ------------------------------

export type ActivitySeriesKey =
  | "reportDownloads"
  | "enquiries"
  | "applications"
  | "subscribers"
  | "contentPublished";

export const ACTIVITY_SERIES: { key: ActivitySeriesKey; label: string }[] = [
  { key: "reportDownloads", label: "Report downloads" },
  { key: "enquiries", label: "Enquiries" },
  { key: "applications", label: "Applications" },
  { key: "subscribers", label: "Subscribers" },
  { key: "contentPublished", label: "Content published" },
];

export type ActivityPoint = { bucket: string } & Record<ActivitySeriesKey, number>;

export type ActivitySeriesMeta = { key: ActivitySeriesKey; label: string };

export type ActivityTrend = {
  granularity: "hour" | "day";
  series: ActivitySeriesMeta[];
  points: ActivityPoint[];
};

// ---- Reports ----------------------------------------------------------------

export type ReportPerformance = {
  id: string;
  title: string;
  downloads: number;
  latestDownloadAt: string | null;
};

export type ReportIntelligence = {
  downloads: number;
  /** Distinct email addresses among download-lead records in the window. */
  uniqueEmails: number;
  latestDownloadAt: string | null;
  trend: TimeSeriesPoint[];
  performance: ReportPerformance[];
  /** Per-report download series for the selected-report drill-down. */
  perReportTrend: { reportId: string; points: TimeSeriesPoint[] }[];
};

// ---- Enquiries --------------------------------------------------------------

export type EnquiryIntelligence = {
  total: number;
  open: number;
  resolved: number;
  spam: number;
  trend: TimeSeriesPoint[];
  statusDistribution: StatusPoint[];
  recent: { id: string; subject: string | null; status: string; createdAt: string }[];
};

// ---- Careers ----------------------------------------------------------------

export type CareerIntelligence = {
  total: number;
  activeVacancies: number;
  trend: TimeSeriesPoint[];
  statusDistribution: StatusPoint[];
  byJob: { id: string; title: string; applications: number }[];
  recent: { id: string; jobTitle: string; status: string; createdAt: string }[];
};

// ---- Newsletter -------------------------------------------------------------

export type NewsletterIntelligence = {
  total: number;
  /** New subscriber records created in the window. */
  newInRange: number;
  confirmed: number;
  pending: number;
  unsubscribed: number;
  trend: TimeSeriesPoint[];
  statusDistribution: StatusPoint[];
};

// ---- Content ----------------------------------------------------------------

export type ContentIntelligence = {
  insightsPublished: number;
  reportsPublished: number;
  totalPublished: number;
  trend: TimeSeriesPoint[];
  byCategory: { id: string; name: string; published: number }[];
  byTag: { id: string; name: string; published: number }[];
  reports: { id: string; title: string; issueLabel: string; publishedAt: string }[];
};

export type LegalOperationsTrendPoint = {
  bucket: string;
  mattersOpened: number;
  tasksPerformed: number;
  diaryEventsPerformed: number;
};

export type LegalOperationsIntelligence = {
  activeMatters: number | null;
  mattersOpened: number | null;
  mattersClosed: number | null;
  tasksPerformed: number | null;
  diaryEventsPerformed: number | null;
  matterStatusDistribution: StatusPoint[];
  granularity: "hour" | "day";
  trend: LegalOperationsTrendPoint[];
};

// ---- Live activity (audit-backed administrative history) --------------------

/**
 * High-level grouping used for feed filtering and visual indicators. Mirrors
 * the real `AuditEntityType` taxonomy — never invents domains.
 */
export type ActivityCategory =
  | "content"
  | "reports"
  | "enquiries"
  | "careers"
  | "newsletter"
  | "media"
  | "legalOperations"
  | "administration";

export const ACTIVITY_CATEGORIES: { value: ActivityCategory; label: string }[] = [
  { value: "reports", label: "Reports" },
  { value: "content", label: "Content" },
  { value: "enquiries", label: "Enquiries" },
  { value: "careers", label: "Careers" },
  { value: "newsletter", label: "Newsletter" },
  { value: "media", label: "Media" },
  { value: "legalOperations", label: "Legal operations" },
  { value: "administration", label: "Administration" },
];

export type ActivityActor = {
  id: string;
  name: string;
  role: string;
};

/** Non-sensitive projection of the affected resource. */
export type ActivityResource = {
  type: string;
  typeLabel: string;
  name: string | null;
};

/** One row in the Live Activity feed — always backed by a real AuditLog row. */
export type ActivityFeedItem = {
  id: string;
  source: ActivityCategory;
  action: string;
  actionLabel: string;
  actor: ActivityActor | null;
  resource: ActivityResource | null;
  at: string;
};

export type ActivityChange = {
  field: string;
  label: string;
  previousValue: string;
  newValue: string;
};

export type ActivityTechnical = {
  entityId: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: { key: string; value: string }[];
};

/** Deliberately shaped activity-detail contract; never the raw DB record. */
export type ActivityDetail = {
  id: string;
  source: ActivityCategory;
  action: string;
  actionLabel: string;
  actor: ActivityActor | null;
  resource: ActivityResource & { id: string | null };
  description: string;
  timestamp: string;
  changes: ActivityChange[];
  technical: ActivityTechnical | null;
};

// ---- Permissions + assembly -------------------------------------------------

export type AnalyticsVisibility = {
  reports: boolean;
  enquiries: boolean;
  careers: boolean;
  newsletter: boolean;
  content: boolean;
  audit: boolean;
  legalOperations: boolean;
};

/** The full dashboard payload for one date range. */
export type AnalyticsDashboard = {
  range: AnalyticsRangeKey;
  generatedAt: string;
  kpis: KpiMetric[];
  activity: ActivityTrend;
  reports: ReportIntelligence | null;
  enquiries: EnquiryIntelligence | null;
  careers: CareerIntelligence | null;
  newsletter: NewsletterIntelligence | null;
  content: ContentIntelligence | null;
  legalOperations: LegalOperationsIntelligence | null;
  recentActivity: ActivityFeedItem[];
  visibility: AnalyticsVisibility;
};