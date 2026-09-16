import { test } from "node:test";
import assert from "node:assert/strict";
import { validateSettings, type SettingsFormValues } from "@/lib/admin/settings-form";

/**
 * Phase 31 — site logo form guardrails (pure).
 *
 * `validateSettings` gates the logo field before anything reaches the save
 * action: an empty id (use the bundled default) passes; a non-empty id must
 * look like a Media id within the column's length budget.
 */

function validValues(overrides: Partial<SettingsFormValues> = {}): SettingsFormValues {
  const heroImages = {
    "corporate-commercial": "",
    "dispute-resolution": "",
    "regulatory-government": "",
    "technology-innovation": "",
    "strategic-advisory": "",
  };
  return {
    siteName: "Sure Path Attorneys",
    tagline: "Commercial, Dispute Resolution & Advisory",
    description:
      "Sure Path Attorneys is a full-service Nigerian law firm.",
    businessHours: "8:00am – 5:00pm, Monday to Friday",
    addressLine1: "No 10 Zambezi Crescent",
    addressLine2: "Maitama",
    addressLine3: "FCT, Abuja",
    phones: ["+234 803 957 7007"],
    email: "info@surepathattorneys.example",
    careersEmail: "careers@surepathattorneys.example",
    linkedin: "",
    x: "",
    instagram: "",
    facebook: "",
    legalDisclaimer:
      "The content of this website is provided for general information only.",
    heroImages,
    logoMediaId: "",
    ...overrides,
  };
}

test("an empty logo id passes validation (keeps the bundled default)", () => {
  assert.equal(validateSettings(validValues()), null);
});

test("a well-formed media id passes validation", () => {
  assert.equal(validateSettings(validValues({ logoMediaId: "cmLOGObeefbeef1234" })), null);
});

test("a malformed media id is rejected with a logo field error", () => {
  const state = validateSettings(validValues({ logoMediaId: "../logo.png" }));
  assert.equal(state?.error, "Please correct the highlighted fields.");
  assert.equal(state?.fieldErrors?.logoMediaId, "The selected logo is not valid — choose it again from the media library.");
});