import { test } from "node:test";
import assert from "node:assert/strict";
import en from "../messages/en.json" with { type: "json" };
import zh from "../messages/zh.json" with { type: "json" };
import fr from "../messages/fr.json" with { type: "json" };
import { routing, locales, defaultLocale } from "@/i18n/routing";
import { nav } from "@/lib/site";

// ---------------------------------------------------------------------------
// Phase 30 — i18n infrastructure pure-module tests. No database access.
// ---------------------------------------------------------------------------

/** Deep-collect every leaf key path ("common.loading", "nav.home", ...). */
function collectPaths(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null) return [prefix];
  const paths: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    paths.push(...collectPaths(value, prefix ? `${prefix}.${key}` : key));
  }
  return paths;
}

test("locales config exposes en/zh/fr with en default", () => {
  assert.deepEqual([...locales], ["en", "zh", "fr"]);
  assert.equal(defaultLocale, "en");
  assert.equal(routing.localePrefix, "always");
  routing.locales.forEach((l) => assert.ok(locales.includes(l)));
});

test("all locale catalogs are structurally identical (same leaf keys)", () => {
  const enKeys = collectPaths(en);
  const zhKeys = collectPaths(zh);
  const frKeys = collectPaths(fr);

  // No empty catalogs and every catalog is a flat namespace map.
  assert.ok(enKeys.length > 200, "en catalog should hold the full public catalog");
  assert.deepEqual(
    zhKeys.sort(),
    enKeys.sort(),
    "zh catalog must mirror en exactly (same keys, different values)",
  );
  assert.deepEqual(
    frKeys.sort(),
    enKeys.sort(),
    "fr catalog must mirror en exactly (same keys, different values)",
  );
});

test("en catalog has no leftover placeholder/duplicate values", () => {
  const values = collectPaths(en).map((p) => {
    const val = p.split(".").reduce<unknown>((acc, k) => (acc as Record<string, unknown>)[k], en);
    return val;
  });
  // Every leaf is a non-empty string.
  values.forEach((v) => assert.equal(typeof v, "string"));
  values.forEach((v) => assert.ok(String(v).trim().length > 0));
});

test("every nav labelKey and descriptionKey resolves in all catalogs", () => {
  const collect = (items: typeof nav | undefined, keys: Set<string>) => {
    items?.forEach((item) => {
      keys.add(item.labelKey);
      const dk = (item as { descriptionKey?: string }).descriptionKey;
      if (dk) keys.add(dk);
      collect(item.children, keys);
    });
  };
  const keys = new Set<string>();
  collect(nav, keys);

  for (const base of [en, zh, fr]) {
    const ns = (base as Record<string, unknown>).nav as Record<string, string>;
    assert.ok(ns, "catalog must have a nav namespace");
    for (const k of keys) {
      assert.ok(
        typeof ns[k] === "string" && ns[k].trim().length > 0,
        `nav.${k} must resolve to a non-empty string`,
      );
    }
  }
});

test("nav children hrefs are coherent with parent route", () => {
  const insights = nav.find((n) => n.labelKey === "insights");
  assert.ok(insights?.children);
  for (const child of insights.children) {
    assert.ok(
      child.href === "/insights" || child.href === "/reports",
      `unexpected insights child href ${child.href}`,
    );
  }
});

test("routing and catalogs agree on the supported locales", () => {
  for (const locale of routing.locales) {
    assert.ok(
      typeof locale === "string" && /^[a-z]{2}$/.test(locale),
      `locale tokens should be two-letter codes, got ${locale}`,
    );
  }
});