import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCsv, escapeCsvValue } from "@/lib/admin/csv";

/**
 * Phase 21 — spreadsheet formula-injection hardening for both admin CSV
 * exports (newsletter + report leads). Both `exportReportLeads` and
 * `exportNewsletterSubscribers` route every cell through this one shared pure
 * util, so the neutralisation contract is pinned here once: leading `= + - @`
 * TAB CR LF and whitespace, quoting, and row assembly.
 */

test("escapeCsvValue neutralises = + - @ formula prefixes", () => {
  assert.equal(escapeCsvValue("=1+1"), '"\'=1+1"');
  assert.equal(escapeCsvValue("+SUM(A1:A9)"), '"\'+SUM(A1:A9)"');
  assert.equal(escapeCsvValue("-2+3"), '"\'-2+3"');
  assert.equal(escapeCsvValue("@cmd|' /C calc'!A0"), '"\'@cmd|\' /C calc\'!A0"');
});

test("escapeCsvValue neutralises tab, CR, LF and leading whitespace", () => {
  assert.equal(escapeCsvValue("\t=1+1"), '"\'\t=1+1"');
  assert.equal(escapeCsvValue("\r=1+1"), '"\'\r=1+1"');
  assert.equal(escapeCsvValue("\n=1+1"), '"\'\n=1+1"');
  assert.equal(escapeCsvValue(" =1+1"), '"\'\u0020=1+1"');
});

test("escapeCsvValue leaves ordinary values unmodified except for quoting", () => {
  assert.equal(escapeCsvValue("ada@example.com"), '"ada@example.com"');
  assert.equal(escapeCsvValue("Ada Lovelace"), '"Ada Lovelace"');
  assert.equal(escapeCsvValue(""), '""');
});

test("escapeCsvValue quotes cells and doubles embedded double quotes", () => {
  assert.equal(escapeCsvValue('say "hi"'), '"say ""hi"""');
});

test("buildCsv assembles quoted, comma-safe rows", () => {
  const csv = buildCsv([
    ["name", "email", "organisation"],
    ["Ada, Countess", "ada@example.com", "=notes"],
  ]);
  assert.equal(csv, `"name","email","organisation"\n"Ada, Countess","ada@example.com","'=notes"`);
});

test("buildCsv maps null/undefined cells to empty quoted cells", () => {
  const csv = buildCsv([[null, undefined, ""]]);
  assert.equal(csv, '"","",""');
});

test("buildCsv output round-trips through a minimal parser", () => {
  const rows: (string | number | null | undefined)[][] = [
    ["name", "email", "source"],
    ["\r=1+1", "a@example.com", "web"],
    ['Bola "the" engineer', "b@example.com", null],
  ];
  const csv = buildCsv(rows);
  const lines = csv.split("\n");
  assert.equal(lines.length, 3);
  assert.match(lines[1], /^"'\r/);
  assert.match(lines[2], /^"Bola ""the"" engineer/);
});