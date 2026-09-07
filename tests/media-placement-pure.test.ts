import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isPlacementKind,
  MEDIA_PLACEMENTS,
  placementAllowedKinds,
  placementLabel,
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

test("both Phase 22 placements are PUBLIC and image-only", () => {
  for (const placement of Object.keys(MEDIA_PLACEMENTS) as (keyof typeof MEDIA_PLACEMENTS)[]) {
    const rule = MEDIA_PLACEMENTS[placement];
    assert.equal(rule.requirePublic, true);
    assert.equal(rule.requireImage, true);
    assert.ok(rule.label.length > 0);
  }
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

test("isPlacementKind accepts exactly the two Phase 22 placements", () => {
  assert.equal(isPlacementKind("article-cover"), true);
  assert.equal(isPlacementKind("team-photo"), true);
  for (const value of ["", "report-cover", "report-pdf", "video", "article", "ARTICLE_COVER"]) {
    assert.equal(isPlacementKind(value), false, `value=${value}`);
  }
});

test("placementLabel returns a readable label", () => {
  assert.equal(placementLabel("article-cover"), "Cover image");
  assert.equal(placementLabel("team-photo"), "Profile photo");
});