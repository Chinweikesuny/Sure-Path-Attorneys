/**
 * Analytics date ranges and time-series bucketing (pure math).
 *
 * Deliberately free of `server-only` and DB imports so this module is safe for
 * client components AND the node:test harness. All aggregation modules import
 * these helpers; the client chart components reuse the same label formatting so
 * server buckets and client axes can never disagree.
 *
 * Timezone: the firm operates in Nigeria, so calendar-day boundaries are the
 * African/Lagos working day. Nigeria has no daylight saving, so the +01:00
 * offset is a constant and every Lagos calendar instant is exactly `utcMs +
 * 3600_000`. Stored timestamps remain UTC instants; only the *grouping* (and
 * the display labels) follow the Lagos calendar.
 */

export const ANALYTICS_TIME_ZONE = "Africa/Lagos";

/** Lagos is UTC+1 year-round (Nigeria observes no daylight saving). */
export const LAGOS_OFFSET_MS = 3_600_000;

export type Granularity = "hour" | "day";

export type AnalyticsRangeKey = "today" | "7d" | "30d" | "90d";

export const ANALYTICS_RANGE_KEYS: readonly AnalyticsRangeKey[] = [
  "today",
  "7d",
  "30d",
  "90d",
] as const;

export const RANGE_LABELS: Record<AnalyticsRangeKey, { short: string; full: string }> = {
  today: { short: "Today", full: "Today" },
  "7d": { short: "7 Days", full: "Last 7 days" },
  "30d": { short: "30 Days", full: "Last 30 days" },
  "90d": { short: "90 Days", full: "Last 90 days" },
};

export type RangeDefinition = {
  key: AnalyticsRangeKey;
  granularity: Granularity;
  /** Inclusive start instant (UTC ms) — start of the first Lagos day. */
  start: number;
  /** Inclusive end instant (UTC ms) — "now" at the moment of assembly. */
  end: number;
  /** Equivalent previous window immediately preceding `start`. */
  previousStart: number;
  previousEnd: number;
  /** Expected number of buckets in [start, end] (used for zero-filling). */
  bucketCount: number;
};

/**
 * UTC instant (ms) of the start of the Lagos calendar day containing `ms`.
 */
export function lagosDayStartUtcMs(ms: number): number {
  const local = new Date(ms + LAGOS_OFFSET_MS);
  return Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - LAGOS_OFFSET_MS;
}

/** Shift a Lagos-day start by a whole number of days (negative = backwards). */
export function shiftLagosDays(dayStartMs: number, days: number): number {
  return dayStartMs + days * 86_400_000;
}

/**
 * Build the aggregation window for a range key.
 *
 * `today`   → the current Lagos calendar day, hourly buckets to the current
 *             hour (comparison: the same wall-clock span of yesterday).
 * `7d`      → today plus the six preceding Lagos days (7 daily buckets).
 * `30d`/`90d` → the preceding 30/90 Lagos days including today. Daily buckets
 *             (a monthly-volume law-firm lead feed does not warrant weekly
 *             condensation).
 *
 * The comparison window is always the same-length window immediately before
 * the current one, aligned to Lagos day boundaries.
 */
export function getRangeDefinition(key: AnalyticsRangeKey, nowMs: number = Date.now()): RangeDefinition {
  const dayStart = lagosDayStartUtcMs(nowMs);

  switch (key) {
    case "today": {
      const delta = nowMs - dayStart;
      const hoursElapsed = Math.max(1, Math.ceil(delta / 3_600_000));
      const start = dayStart;
      return {
        key,
        granularity: "hour",
        start,
        end: nowMs,
        previousStart: dayStart - 86_400_000,
        previousEnd: start,
        bucketCount: hoursElapsed,
      };
    }
    case "7d": {
      const start = shiftLagosDays(dayStart, -6);
      return {
        key,
        granularity: "day",
        start,
        end: nowMs,
        previousStart: shiftLagosDays(start, -7),
        previousEnd: start,
        bucketCount: 7,
      };
    }
    case "30d": {
      const start = shiftLagosDays(dayStart, -29);
      return {
        key,
        granularity: "day",
        start,
        end: nowMs,
        previousStart: shiftLagosDays(start, -30),
        previousEnd: start,
        bucketCount: 30,
      };
    }
    case "90d": {
      const start = shiftLagosDays(dayStart, -89);
      return {
        key,
        granularity: "day",
        start,
        end: nowMs,
        previousStart: shiftLagosDays(start, -90),
        previousEnd: start,
        bucketCount: 90,
      };
    }
  }
}

/** Step (ms) between two consecutive buckets of a granularity. */
export function bucketStepMs(granularity: Granularity): number {
  return granularity === "hour" ? 3_600_000 : 86_400_000;
}

/** ISO string for a UTC instant used as a chart x-value (millisecond ms). */
export function toIsoInstant(ms: number): string {
  return new Date(ms).toISOString();
}

/** Postgres `to_char` format emitted for a granularity (used by the raw SQL
 *  bucket queries; the grouping happens in the Africa/Lagos calendar). */
export function bucketFormat(granularity: Granularity): string {
  return granularity === "hour" ? 'YYYY-MM-DD"T"HH24' : "YYYY-MM-DD";
}

/**
 * UTC ms of a bucket's start instant from a `${bucketFormat}` key emitted in
 * the Lagos calendar (e.g. "2026-09-14" or "2026-09-14T18").
 */
export function bucketKeyToMs(key: string, granularity: Granularity): number {
  const parts = key.split("T");
  const [y, m, d] = parts[0].split("-").map(Number);
  const hour = granularity === "hour" ? Number(parts[1] ?? 0) : 0;
  return Date.UTC(y, m - 1, d, hour) - LAGOS_OFFSET_MS;
}

/** UTC ms of a bucket's start instant from its `startMs` and index. */
export function bucketAt(startMs: number, index: number, granularity: Granularity): number {
  return startMs + index * bucketStepMs(granularity);
}

export type BucketCount = number;

/** Map a raw aggregate row (bucket start UTC ms → count) into a sorted,
 *  zero-filled series of `bucketCount` points starting at `startMs`. */
export function zeroFillSeries(
  rows: { bucketMs: number; count: BucketCount }[],
  startMs: number,
  bucketCount: number,
  granularity: Granularity,
): { bucket: string; value: number }[] {
  const byMs = new Map<number, number>();
  for (const row of rows) byMs.set(row.bucketMs, Number(row.count) || 0);
  const out: { bucket: string; value: number }[] = [];
  for (let i = 0; i < bucketCount; i += 1) {
    const ms = bucketAt(startMs, i, granularity);
    out.push({ bucket: toIsoInstant(ms), value: byMs.get(ms) ?? 0 });
  }
  return out;
}

/** Readable Lagos-axis label for a UTC instant bucket. */
export function formatBucketLabel(ms: number | string, granularity: Granularity, timeZone = ANALYTICS_TIME_ZONE): string {
  const value = typeof ms === "string" ? new Date(ms).getTime() : ms;
  if (granularity === "hour") {
    return new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone,
    }).format(value);
  }
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    timeZone,
  }).format(value);
}

/** Compact label for a UTC instant bucket as a tooltip (adds the year). */
export function formatBucketTooltip(ms: number | string, granularity: Granularity, timeZone = ANALYTICS_TIME_ZONE): string {
  const value = typeof ms === "string" ? new Date(ms).getTime() : ms;
  if (granularity === "hour") {
    return new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone,
    }).format(value);
  }
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone,
  }).format(value);
}

/**
 * Percentage change of `current` against `previous`, or null when there is no
 * meaningful basis (previous is zero/absent). Never fabricates a delta.
 */
export function changePercentage(current: number, previous: number | null | undefined): number | null {
  if (previous === null || previous === undefined || previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Normalise a format-hint string of a KPI delta into a signed label
 * ("+18%"/"−7%"/"—"). `null` renders as an en dash and means "insufficient
 * prior data".
 */
export function deltaLabel(changePct: number | null): string | null {
  if (changePct === null) return null;
  if (changePct === 0) return "0%";
  const sign = changePct > 0 ? "+" : "−";
  return `${sign}${Math.abs(changePct)}%`;
}