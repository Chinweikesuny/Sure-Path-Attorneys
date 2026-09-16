import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isPlacementKind,
  MEDIA_PLACEMENTS,
  placementAllowedKinds,
  placementLabel,
  placementUploadTarget,
} from "@/lib/admin/media-placement";

test("article-cover allows the article cover kinds plus general usable images", () => {
  assert.deepEqual(placementAllowedKinds("article-cover"), [
    "ARTICLE_COVER",
    "GENERAL_IMAGE",
    "IMAGE",
  ]);
});

test("team-photo allows the team photo kinds plus general usable images", () => {
  assert.deepEqual(placementAllowedKinds("team-photo"), [
    "TEAM_PHOTO",
    "GENERAL_IMAGE",
    "IMAGE",
  ]);
});

test("report placements: cover browses any public image kind, PDF stays Monthly Report only", () => {
  assert.deepEqual(placementAllowedKinds("report-cover"), [
    "MONTHLY_REPORT",
    "GENERAL_IMAGE",
    "IMAGE",
    "ARTICLE_COVER",
    "TEAM_PHOTO",
  ]);
  assert.deepEqual(placementAllowedKinds("report-pdf"), ["MONTHLY_REPORT"]);
});

test("every placement rule is complete and image/PDF constraints are mutually exclusive", () => {
  for (const placement of Object.keys(MEDIA_PLACEMENTS) as (keyof typeof MEDIA_PLACEMENTS)[]) {
    const rule = MEDIA_PLACEMENTS[placement];
    assert.ok(rule.label.length > 0);
    assert.ok(rule.allowedKinds.length > 0);
    assert.ok(rule.uploadKind.length > 0);
    assert.ok(rule.uploadVisibility.length > 0);
    assert.ok(rule.visibilityFilter === "public" || rule.visibilityFilter === "any");
    assert.equal(Boolean(rule.requireImage), Boolean(!rule.requirePdf));
  }
});

test("image placements are public-only and upload as PUBLIC images", () => {
  for (const placement of ["article-cover", "team-photo", "report-cover", "hero-image", "site-logo"] as const) {
    assert.equal(MEDIA_PLACEMENTS[placement].requireImage, true);
    assert.equal(MEDIA_PLACEMENTS[placement].visibilityFilter, "public");
  }
  assert.equal(MEDIA_PLACEMENTS["article-cover"].requireImage, true);
  assert.equal(MEDIA_PLACEMENTS["team-photo"].requireImage, true);
});

test("report-cover uploads land as GENERAL_IMAGE (MONTHLY_REPORT is PDF-only)", () => {
  assert.deepEqual(placementUploadTarget("report-cover"), {
    kind: "GENERAL_IMAGE",
    visibility: "PUBLIC",
  });
});

test("report-pdf surfaces any visibility and is PDF-only", () => {
  assert.equal(MEDIA_PLACEMENTS["report-pdf"].requirePdf, true);
  assert.equal(MEDIA_PLACEMENTS["report-pdf"].visibilityFilter, "any");
  assert.deepEqual(placementUploadTarget("report-pdf"), {
    kind: "MONTHLY_REPORT",
    visibility: "PUBLIC",
  });
});

test("hero-image uploads land as GENERAL_IMAGE and browse excludes PDF-only kinds", () => {
  assert.deepEqual(placementUploadTarget("hero-image"), {
    kind: "GENERAL_IMAGE",
    visibility: "PUBLIC",
  });
  assert.deepEqual(placementAllowedKinds("hero-image"), [
    "GENERAL_IMAGE",
    "IMAGE",
    "ARTICLE_COVER",
    "TEAM_PHOTO",
  ]);
});

test("site-logo uploads land as GENERAL_IMAGE and browses the shared image kinds", () => {
  assert.deepEqual(placementUploadTarget("site-logo"), {
    kind: "GENERAL_IMAGE",
    visibility: "PUBLIC",
  });
  assert.deepEqual(placementAllowedKinds("site-logo"), [
    "GENERAL_IMAGE",
    "IMAGE",
    "ARTICLE_COVER",
    "TEAM_PHOTO",
  ]);
});

test("placementAllowedKinds returns a fresh copy each call", () => {
  const first = placementAllowedKinds("article-cover");
  first.length = 0;
  assert.deepEqual(placementAllowedKinds("article-cover"), [
    "ARTICLE_COVER",
    "GENERAL_IMAGE",
    "IMAGE",
  ]);
});

test("isPlacementKind accepts exactly the six known placements", () => {
  for (const placement of ["article-cover", "team-photo", "report-cover", "report-pdf", "hero-image", "site-logo"]) {
    assert.equal(isPlacementKind(placement), true, `placement=${placement}`);
  }
  for (const value of ["", "video", "article", "ARTICLE_COVER", "cover", "pdf"]) {
    assert.equal(isPlacementKind(value), false, `value=${value}`);
  }
});

test("placementLabel returns a readable label", () => {
  assert.equal(placementLabel("article-cover"), "Cover image");
  assert.equal(placementLabel("team-photo"), "Profile photo");
  assert.equal(placementLabel("report-cover"), "Cover image");
  assert.equal(placementLabel("report-pdf"), "PDF edition");
  assert.equal(placementLabel("hero-image"), "Hero cover image");
  assert.equal(placementLabel("site-logo"), "Site logo");
});