import { test } from "node:test";
import assert from "node:assert/strict";
import { MatterType } from "@prisma/client";
import {
  MATTER_TYPE_CODES,
  lagosYear,
  matterNumberPrefix,
  nextMatterNumber,
} from "@/lib/legal-operations/matter-number";
import {
  defaultMatterDiaryEventType,
  defaultMatterDiaryStart,
  nextMondayNineAmLagos,
  toLagosDateTimeLocalInput,
} from "@/lib/legal-operations/matter-diary";

test("every matter type maps to a distinct internal reference code", () => {
  const allTypes = Object.values(MatterType);
  assert.equal(Object.keys(MATTER_TYPE_CODES).length, allTypes.length);
  const codes = allTypes.map((type) => MATTER_TYPE_CODES[type]);
  assert.equal(new Set(codes).size, codes.length);
  for (const code of codes) {
    assert.match(code, /^[A-Z]{3}$/);
  }

  const prefixes = allTypes.map((type) => matterNumberPrefix(type, 2026));
  assert.equal(new Set(prefixes).size, prefixes.length);
  assert.equal(matterNumberPrefix(MatterType.LITIGATION, 2026), "SPA/LIT/2026/");
  assert.equal(matterNumberPrefix(MatterType.ARBITRATION, 2026), "SPA/ARB/2026/");
});

test("nextMatterNumber sequences from highest matching suffix, not count", () => {
  assert.equal(nextMatterNumber("SPA/LIT/2026/", []), "SPA/LIT/2026/001");
  assert.equal(
    nextMatterNumber("SPA/LIT/2026/", [
      "SPA/LIT/2026/001",
      "SPA/LIT/2026/004",
      "SPA/LIT/2026/002",
    ]),
    "SPA/LIT/2026/005",
  );
  assert.equal(
    nextMatterNumber("SPA/LIT/2026/", ["SPA/LIT/2026/7"]),
    "SPA/LIT/2026/008",
  );
});

test("nextMatterNumber ignores other types, years and non-numeric suffixes", () => {
  assert.equal(
    nextMatterNumber("SPA/LIT/2026/", [
      "SPA/ARB/2026/019",
      "SPA/LIT/2025/040",
      "SPA/LIT/2026/OLD",
      "SPA/LIT/2026/",
      "SPA/LIT/20260/009",
    ]),
    "SPA/LIT/2026/001",
  );
  assert.equal(
    nextMatterNumber("SPA/ARB/2026/", ["SPA/LIT/2026/050", "SPA/ARB/2026/003"]),
    "SPA/ARB/2026/004",
  );
});

test("nextMatterNumber continues cleanly past three digits", () => {
  assert.equal(
    nextMatterNumber("SPA/MED/2026/", ["SPA/MED/2026/999"]),
    "SPA/MED/2026/1000",
  );
});

test("lagosYear uses Africa/Lagos calendar year rather than UTC", () => {
  assert.equal(lagosYear(new Date("2026-12-31T23:30:00.000Z")), 2027);
  assert.equal(lagosYear(new Date("2026-01-01T00:30:00.000Z")), 2026);
});

test("defaultMatterDiaryEventType aligns with the matter type", () => {
  assert.equal(defaultMatterDiaryEventType(MatterType.LITIGATION), "HEARING");
  assert.equal(defaultMatterDiaryEventType(MatterType.ARBITRATION), "ARBITRATION_SESSION");
  assert.equal(defaultMatterDiaryEventType(MatterType.MEDIATION), "MEDIATION_SESSION");
  assert.equal(defaultMatterDiaryEventType(MatterType.ADVISORY), "MEETING");
});

test("toLagosDateTimeLocalInput formats datetime-local values in Lagos time", () => {
  assert.equal(
    toLagosDateTimeLocalInput(new Date("2026-03-10T14:30:00.000Z")),
    "2026-03-10T15:30",
  );
  assert.equal(
    toLagosDateTimeLocalInput(new Date("2026-03-09T23:30:00.000Z")),
    "2026-03-10T00:30",
  );
});

test("nextMondayNineAmLagos returns 09:00 Lagos on the coming Monday", () => {
  assert.equal(
    nextMondayNineAmLagos(new Date("2026-03-02T08:00:00+01:00")).toISOString(),
    "2026-03-09T08:00:00.000Z",
  );
  assert.equal(
    nextMondayNineAmLagos(new Date("2026-03-07T10:00:00+01:00")).toISOString(),
    "2026-03-09T08:00:00.000Z",
  );
});

test("defaultMatterDiaryStart prefers a future limitation date at 09:00 Lagos", () => {
  const now = new Date("2026-03-01T00:00:00Z");
  assert.equal(
    defaultMatterDiaryStart(new Date("2026-04-15T00:00:00+01:00"), now).toISOString(),
    "2026-04-15T08:00:00.000Z",
  );
  assert.equal(
    defaultMatterDiaryStart(new Date("2026-02-01T00:00:00+01:00"), now).toISOString(),
    "2026-03-02T08:00:00.000Z",
  );
});
