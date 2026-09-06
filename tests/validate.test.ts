import { test } from "node:test";
import assert from "node:assert/strict";
import {
  effectiveSearchPage,
  normalizeSearchQuery,
  parseSearchPage,
  SEARCH_MAX_PAGE,
  SEARCH_PAGE_SIZE,
  SEARCH_QUERY_MAX_LENGTH,
  validateSearchQuery,
} from "@/lib/search/validate";

test("normalizeSearchQuery trims and collapses runs of Unicode whitespace", () => {
  assert.equal(normalizeSearchQuery("  arbitration   law  "), "arbitration law");
  assert.equal(normalizeSearchQuery("\tcorporate\n  advisory\u00a0merger"), "corporate advisory merger");
  assert.equal(normalizeSearchQuery("   "), "");
  assert.equal(normalizeSearchQuery(""), "");
});

test("validateSearchQuery rejects empty (including whitespace-only) queries", () => {
  for (const raw of [null, undefined, "", "   ", "\n\t "]) {
    const v = validateSearchQuery(raw);
    assert.equal(v.ok, false);
    assert.equal(v.reason, "empty");
    if (!v.ok) assert.ok(v.message.length > 0);
  }
});

test("validateSearchQuery returns the normalized query for valid input", () => {
  const v = validateSearchQuery("  mergers   & acquisitions  ");
  assert.equal(v.ok, true);
  if (v.ok) assert.equal(v.query, "mergers & acquisitions");
});

test("validateSearchQuery enforces the 120-character ceiling at the boundary", () => {
  const atLimit = "x".repeat(SEARCH_QUERY_MAX_LENGTH);
  const over = "x".repeat(SEARCH_QUERY_MAX_LENGTH + 1);

  const ok = validateSearchQuery(atLimit);
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.query.length, SEARCH_QUERY_MAX_LENGTH);

  const bad = validateSearchQuery(over);
  assert.equal(bad.ok, false);
  assert.equal(bad.reason, "too-long");
  if (!bad.ok) assert.ok(bad.message.includes(String(SEARCH_QUERY_MAX_LENGTH)));
});

test("validation counts Unicode characters, not UTF-16 code units", () => {
  const heavy = "\u{1F30D}".repeat(SEARCH_QUERY_MAX_LENGTH);
  assert.equal(heavy.length, SEARCH_QUERY_MAX_LENGTH * 2);
  const v = validateSearchQuery(`law ${heavy}`);
  assert.equal(v.ok, false);
  assert.equal(v.reason, "too-long");
});

test("parseSearchPage maps absent and malformed values to page 1", () => {
  for (const raw of [undefined, null, "", " ", "0", "-3", "abc", "2.5", "NaN", "Infinity"]) {
    assert.equal(parseSearchPage(typeof raw === "string" ? raw : raw as string | null | undefined), 1, `raw=${String(raw)}`);
  }
});

test("parseSearchPage accepts positive integers", () => {
  assert.equal(parseSearchPage("1"), 1);
  assert.equal(parseSearchPage("2"), 2);
  assert.equal(parseSearchPage("999"), 999);
});

test("effectiveSearchPage clamps into the servable range and never exceeds SEARCH_MAX_PAGE", () => {
  assert.equal(effectiveSearchPage(0, 5), 1);
  assert.equal(effectiveSearchPage(-10, 5), 1);
  assert.equal(effectiveSearchPage(3, 5), 3);
  assert.equal(effectiveSearchPage(9, 5), 5);
  assert.equal(effectiveSearchPage(1, 0), 1);
  assert.equal(effectiveSearchPage(SEARCH_MAX_PAGE + 50, 9999), SEARCH_MAX_PAGE);
});

test("page size is fixed server-side at 12", () => {
  assert.equal(SEARCH_PAGE_SIZE, 12);
});

test("SEARCH_MAX_PAGE bounds pagination depth", () => {
  assert.equal(SEARCH_MAX_PAGE, 100);
});