export {
  ANALYTICS_RANGE_KEYS,
  ANALYTICS_TIME_ZONE,
  RANGE_LABELS,
  bucketAt,
  bucketFormat,
  bucketKeyToMs,
  bucketStepMs,
  changePercentage,
  deltaLabel,
  formatBucketLabel,
  formatBucketTooltip,
  getRangeDefinition,
  lagosDayStartUtcMs,
  shiftLagosDays,
  toIsoInstant,
  zeroFillSeries,
  type AnalyticsRangeKey,
  type Granularity,
  type RangeDefinition,
} from "./ranges";

export {
  ACTIVITY_CATEGORIES,
  ACTIVITY_SERIES,
  type ActivityActor,
  type ActivityCategory,
  type ActivityChange,
  type ActivityDetail,
  type ActivityFeedItem,
  type ActivityPoint,
  type ActivityResource,
  type ActivitySeriesKey,
  type ActivityTechnical,
  type ActivityTrend,
  type AnalyticsDashboard,
  type AnalyticsVisibility,
  type CareerIntelligence,
  type ContentIntelligence,
  type EnquiryIntelligence,
  type KpiMetric,
  type LegalOperationsIntelligence,
  type LegalOperationsTrendPoint,
  type NewsletterIntelligence,
  type ReportIntelligence,
  type StatusPoint,
  type TimeSeriesPoint,
} from "./types";

/**
 * NOTE: the DB-backed aggregation service (`./service`) is intentionally NOT
 * re-exported here. This barrel is client-safe — importing it must never pull
 * Prisma/`pg` into a browser bundle. Server code imports the service directly
 * from `@/lib/analytics/service`.
 */