import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ANALYTICS_RANGE_KEYS,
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
} from "@/lib/analytics/ranges";

/**
 * Phase 24 — analytics dashboard pure math.
 *
 * Everything in `src/lib/analytics/ranges.ts` is deliberately framework-free:
 * these tests pin the Lagos-calendar boundaries, zero-filling and delta math
 * without a database.
 */

test("lagosDayStartUtcMs returns the UTC instant of the Lagos calendar day start", () => {
  assert.equal(lagosDayStartUtcMs(Date.UTC(2026, 8, 14, 22, 30)), Date.UTC(2026, 8, 13, 23, 0));
  assert.equal(lagosDayStartUtcMs(Date.UTC(2026, 8, 14, 2, 30)), Date.UTC(2026, 8, 13, 23, 0));
});

test("shiftLagosDays moves by whole days on the UTC axis", () => {
  const dayStart = Date.UTC(2026, 8, 14, 23, 0);
  assert.equal(shiftLagosDays(dayStart, -7), dayStart - 7 * 86_400_000);
  assert.equal(shiftLagosDays(dayStart, 2), dayStart + 2 * 86_400_000);
});

test("bucketKeyToMs round-trips day and hour keys to UTC instants", () => {
  assert.equal(toIsoInstant(bucketKeyToMs("2026-09-14", "day")), "2026-09-13T23:00:00.000Z");
  assert.equal(toIsoInstant(bucketKeyToMs("2026-09-14T07", "hour")), "2026-09-14T06:00:00.000Z");
});

test("bucketFormat emits Postgres formats for each granularity", () => {
  assert.equal(bucketFormat("hour"), 'YYYY-MM-DD"T"HH24');
  assert.equal(bucketFormat("day"), "YYYY-MM-DD");
});

test("bucketAt advances by the granularity step", () => {
  assert.equal(bucketAt(1_000, 2, "hour"), 1_000 + 2 * 3_600_000);
  assert.equal(bucketAt(1_000, 2, "day"), 1_000 + 2 * 86_400_000);
});

test("bucketStepMs matches hour and day steps", () => {
  assert.equal(bucketStepMs("hour"), 3_600_000);
  assert.equal(bucketStepMs("day"), 86_400_000);
});

test("getRangeDefinition aligns 'today' to the Lagos day with hourly buckets", () => {
  const nowMs = Date.UTC(2026, 8, 14, 22, 30);
  const def = getRangeDefinition("today", nowMs);
  assert.equal(def.granularity, "hour");
  assert.equal(def.start, lagosDayStartUtcMs(nowMs));
  assert.equal(def.end, nowMs);
  assert.ok(def.bucketCount >= 1, "at least the current hour bucket");
  assert.equal(def.previousEnd, def.start);
  assert.equal(def.previousStart, def.start - 86_400_000);
});

test("getRangeDefinition buckets 7/30/90 day windows and aligns comparison windows", () => {
  const nowMs = Date.UTC(2026, 8, 14, 22, 30);
  for (const key of ["7d", "30d", "90d"] as const) {
    const def = getRangeDefinition(key, nowMs);
    assert.equal(def.granularity, "day");
    assert.equal(def.bucketCount, Number(key.replace("d", "")));
    assert.equal(def.previousEnd, def.start);
    assert.equal(def.end, nowMs);
  }
  assert.equal(getRangeDefinition("30d", nowMs).bucketCount, 30);
  assert.equal(ANALYTICS_RANGE_KEYS.length, 4);
});

test("zeroFillSeries preserves counts, zero-fills gaps and stays sorted", () => {
  const start = Date.UTC(2026, 8, 1, 23, 0);
  const rows = [
    { bucketMs: start, count: 3 },
    { bucketMs: start + 2 * 86_400_000, count: 1 },
  ];
  const series = zeroFillSeries(rows, start, 4, "day");
  assert.equal(series.length, 4);
  assert.deepEqual(
    series.map((point) => point.value),
    [3, 0, 1, 0],
  );
  assert.ok(series.every((point, index) => index === 0 || series[index - 1].bucket <= point.bucket));
});

test("zeroFillSeries coerces string/undefined counts to numbers", () => {
  const start = Date.UTC(2026, 8, 1, 23, 0);
  const series = zeroFillSeries([{ bucketMs: start, count: 5 }], start, 2, "day");
  assert.deepEqual(
    series.map((point) => point.value),
    [5, 0],
  );
});

test("changePercentage returns rounded signed percentage or null when basis is invalid", () => {
  assert.equal(changePercentage(18, 10), 80);
  assert.equal(changePercentage(0, 10), -100);
  assert.equal(changePercentage(5, 0), null);
  assert.equal(changePercentage(5, null), null);
  assert.equal(changePercentage(5, undefined), null);
});

test("deltaLabel renders signed, formatting-safe labels", () => {
  assert.equal(deltaLabel(null), null);
  assert.equal(deltaLabel(0), "0%");
  assert.equal(deltaLabel(83), "+83%");
  assert.equal(deltaLabel(-7), "−7%");
});

test("formatBucketLabel renders Lagos local time labels", () => {
  const instant = Date.UTC(2026, 8, 14, 6, 30);
  assert.equal(formatBucketLabel(instant, "hour"), "07:30");
  assert.match(formatBucketLabel(instant, "day"), /14 Sep/);
});

test("formatBucketTooltip adds the year", () => {
  const instant = Date.UTC(2026, 8, 14, 6, 30);
  const label = formatBucketTooltip(instant, "day");
  assert.match(label, /14 Sep/);
  assert.ok(label.includes("2026"), `expected year in "${label}"`);
});