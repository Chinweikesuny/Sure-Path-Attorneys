import { test } from "node:test";
import assert from "node:assert/strict";
import { HERO_POSITIONS, isHeroPosition } from "@/lib/home/hero-positions";
import { parseHeroOverrides, sameHeroOverrides } from "@/lib/home/hero-overrides";

test("isHeroPosition accepts exactly the five default slide ids", () => {
  for (const pos of HERO_POSITIONS) {
    assert.equal(isHeroPosition(pos), true, `pos=${pos}`);
  }
  for (const value of ["", "hero-image", "article", "all", "position", "corporate"]) {
    assert.equal(isHeroPosition(value), false, `value=${value}`);
  }
});

test("parseHeroOverrides returns [] for non-array input", () => {
  assert.deepEqual(parseHeroOverrides(null), []);
  assert.deepEqual(parseHeroOverrides(undefined), []);
  assert.deepEqual(parseHeroOverrides("json"), []);
  assert.deepEqual(parseHeroOverrides(42), []);
});

test("parseHeroOverrides drops malformed entries and preserves valid ones in first-seen order", () => {
  const result = parseHeroOverrides([
    null,
    { position: "unknown", mediaId: "123", changedAt: new Date().toISOString() },
    { position: "dispute-resolution", mediaId: "", changedAt: new Date().toISOString() },
    { position: "dispute-resolution", mediaId: "changed-later", changedAt: "2026-09-15T00:00:00.000Z" },
    { position: "technology-innovation", mediaId: "def456", changedAt: "2026-09-14T11:00:00.000Z" },
    { position: "dispute-resolution", mediaId: "abc123", changedAt: "2026-09-14T10:00:00.000Z" },
  ]);

  assert.equal(result.length, 2);
  assert.deepEqual(result[0], { position: "dispute-resolution", mediaId: "changed-later", changedAt: "2026-09-15T00:00:00.000Z" });
  assert.deepEqual(result[1], { position: "technology-innovation", mediaId: "def456", changedAt: "2026-09-14T11:00:00.000Z" });
});

test("parseHeroOverrides trims whitespace on mediaId", () => {
  const result = parseHeroOverrides([
    { position: "regulatory-government", mediaId: "  id-123  ", changedAt: "2026-09-01T00:00:00.000Z" },
  ]);

  assert.equal(result.length, 1);
  assert.equal(result[0].mediaId, "id-123");
});

test("parseHeroOverrides enforces max one entry per position, keeping the first seen", () => {
  const result = parseHeroOverrides([
    { position: "corporate-commercial", mediaId: "first", changedAt: "2026-09-01T00:00:00.000Z" },
    { position: "corporate-commercial", mediaId: "second", changedAt: "2026-09-02T00:00:00.000Z" },
  ]);

  assert.equal(result.length, 1);
  assert.equal(result[0].mediaId, "first");
});

test("parseHeroOverrides drops entries whose changedAt is not a valid ISO date", () => {
  const result = parseHeroOverrides([
    { position: "strategic-advisory", mediaId: "id", changedAt: "not-a-date" },
    { position: "strategic-advisory", mediaId: "id", changedAt: new Date().toISOString() },
  ]);

  assert.equal(result.length, 1);
  assert.ok(result[0].changedAt.length > 0);
});

test("sameHeroOverrides returns true when media selections match regardless of changedAt", () => {
  const a = [
    { position: "corporate-commercial" as const, mediaId: "m1", changedAt: "2026-01-01T00:00:00.000Z" },
  ];
  const b = [
    { position: "corporate-commercial" as const, mediaId: "m1", changedAt: "2099-12-31T23:59:59.999Z" },
  ];
  assert.equal(sameHeroOverrides(a, b), true);
});

test("sameHeroOverrides returns false when a position's media id differs", () => {
  const a = [
    { position: "corporate-commercial" as const, mediaId: "m1", changedAt: "" },
  ];
  const b = [
    { position: "corporate-commercial" as const, mediaId: "m2", changedAt: "" },
  ];
  assert.equal(sameHeroOverrides(a, b), false);
});

test("sameHeroOverrides treats empty arrays and all-default arrays as equal", () => {
  assert.equal(sameHeroOverrides([], []), true);
});