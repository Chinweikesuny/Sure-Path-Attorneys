/**
 * Pure lead-operations math (Phase 20).
 *
 * Deliberately free of `server-only` and DB imports so it is safe for client
 * components AND the node:test harness. The server-only query layer
 * (`analytics.ts`) imports these; client UI imports them directly for badges,
 * aging and follow-up labels.
 */

export type MonthPoint = { bucket: string; count: number };

/** Canonical "YYYY-MM" key for a date (UTC), used for all monthly buckets. */
export function monthKey(value: Date | string): string {
  const d = typeof value === "string" ? new Date(value) : value;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Inclusive count of calendar months between two "YYYY-MM" keys. */
export function monthSpanLength(start: string, end: string): number {
  const [sy, sm] = start.split("-").map(Number);
  const [ey, em] = end.split("-").map(Number);
  return (ey - sy) * 12 + (em - sm) + 1;
}

/**
 * Fill a monthly series across `[start, end]` (inclusive), zero-filling missing
 * buckets. Input points may arrive unordered or with gaps.
 */
export function fillMonthSeries(
  points: MonthPoint[],
  start: string,
  end: string,
): MonthPoint[] {
  const byBucket = new Map(points.map((point) => [point.bucket, point.count]));
  const [sy, sm] = start.split("-").map(Number);
  const span = Math.max(0, monthSpanLength(start, end));
  const out: MonthPoint[] = [];
  let y = sy;
  let m = sm;
  for (let i = 0; i < span; i += 1) {
    const key = `${y}-${String(m).padStart(2, "0")}`;
    out.push({ bucket: key, count: byBucket.get(key) ?? 0 });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

/** Start/end "YYYY-MM" keys for the trailing `monthsBack` calendar months. */
export function monthSeriesSpan(
  monthsBack: number,
  now: Date = new Date(),
): { start: string; end: string } {
  const end = monthKey(now);
  const cursor = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (monthsBack - 1), 1),
  );
  return { start: monthKey(cursor), end };
}

/** Arithmetic mean, or null for an empty array. */
export function averageMs(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Whole calendar days between two dates (UTC), floored. */
export function elapsedDays(from: Date | string, to: Date | string = new Date()): number {
  const a = typeof from === "string" ? new Date(from) : from;
  const b = typeof to === "string" ? new Date(to) : to;
  return Math.floor((b.getTime() - a.getTime()) / 86_400_000);
}

/** Human duration for a millisecond span (e.g. "2d 3h", "45m"). */
export function formatDurationMs(ms: number): string {
  const seconds = Math.round(ms / 1000);
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor((seconds % 86_400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${Math.max(0, minutes)}m`;
}

export type FollowUpOutcome = "none" | "overdue" | "due-today" | "scheduled";

/** Classify an enquiry follow-up date relative to today (UTC calendar day). */
export function followUpOutcome(
  followUpAt: Date | string | null,
  now: Date = new Date(),
): FollowUpOutcome {
  if (!followUpAt) return "none";
  const d = typeof followUpAt === "string" ? new Date(followUpAt) : followUpAt;
  const startOfDay = (value: Date) =>
    Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate());
  const today = startOfDay(now);
  const target = startOfDay(d);
  if (target < today) return "overdue";
  if (target === today) return "due-today";
  return "scheduled";
}

/** Percentage 0..100, or null when the denominator is zero. */
export function percentage(part: number, whole: number): number | null {
  if (whole <= 0) return null;
  return Math.round((part / whole) * 100);
}

export type StatusPoint<Status extends string> = { status: Status; count: number };

/** Normalise Prisma groupBy `_count` rows into ordered status points. */
export function toStatusPoints<Status extends string>(
  groups: { status: Status; _count: { _all: number } }[],
): StatusPoint<Status>[] {
  return groups
    .map((group) => ({ status: group.status, count: group._count._all }))
    .sort((a, b) => b.count - a.count);
}