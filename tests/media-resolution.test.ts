import { after, test } from "node:test";
import assert from "node:assert/strict";
import { MediaKind, MediaVisibility } from "@prisma/client";
import { db } from "@/lib/db";
import { isMediaIntentMode, resolveMediaIntent } from "@/lib/admin/media-resolution";

/**
 * Phase 22 — legacy/select/clear resolution matrix, pinned against a real DB.
 *
 * Covers the article-cover contract exactly as the insights server actions use
 * it: select re-validates against the DB and derives the canonical URL, clear
 * drops FK + URL, preserve keeps an existing DB relationship (ignoring the
 * client legacy URL) or honors the legacy URL text when there is no FK.
 */

const SUFFIX = Date.now().toString(36);
const unique = (word: string) => `${word}-${SUFFIX}`;

const createdMedia: string[] = [];

const LEGACY = unique("https://cdn.example.test/legacy") + ".jpg";

async function makeMedia(overrides: {
  kind: MediaKind;
  visibility?: MediaVisibility;
  mimeType?: string;
}) {
  const row = await db.media.create({
    data: {
      kind: overrides.kind,
      visibility: overrides.visibility ?? MediaVisibility.PUBLIC,
      mimeType: overrides.mimeType ?? "image/jpeg",
      url: unique("https://cdn.example.test/media") + ".jpg",
    },
    select: { id: true, url: true },
  });
  createdMedia.push(row.id);
  return row;
}

after(async () => {
  await db.media.deleteMany({ where: { id: { in: createdMedia } } });
});

test("intent mode narrowing accepts only the three explicit modes", () => {
  assert.equal(isMediaIntentMode("preserve"), true);
  assert.equal(isMediaIntentMode("select"), true);
  assert.equal(isMediaIntentMode("clear"), true);
  assert.equal(isMediaIntentMode(""), false);
  assert.equal(isMediaIntentMode("override"), false);
});

test("preserve with no existing FK and no legacy URL keeps everything null (create)", async () => {
  const resolution = await resolveMediaIntent(
    "article-cover",
    { mode: "preserve", mediaId: null, legacyUrl: null },
    null,
  );
  assert.ok(resolution.ok);
  if (!resolution.ok) return;
  assert.equal(resolution.mediaId, null);
  assert.equal(resolution.url, null);
});

test("preserve with no existing FK honors the legacy URL text (create / legacy row)", async () => {
  const resolution = await resolveMediaIntent(
    "article-cover",
    { mode: "preserve", mediaId: null, legacyUrl: LEGACY },
    null,
  );
  assert.ok(resolution.ok);
  if (!resolution.ok) return;
  assert.equal(resolution.mediaId, null);
  assert.equal(resolution.url, LEGACY);
});

test("select accepts a valid PUBLIC image and derives the canonical URL", async () => {
  const media = await makeMedia({ kind: MediaKind.ARTICLE_COVER });
  const resolution = await resolveMediaIntent(
    "article-cover",
    { mode: "select", mediaId: media.id, legacyUrl: LEGACY },
    null,
  );
  assert.ok(resolution.ok);
  if (!resolution.ok) return;
  assert.equal(resolution.mediaId, media.id);
  assert.equal(resolution.url, media.url);
});

test("select rejects wrong-kind, non-image and PRIVATE assets", async () => {
  const cv = await makeMedia({ kind: MediaKind.CV, visibility: MediaVisibility.PRIVATE });
  const pdf = await makeMedia({ kind: MediaKind.GENERAL_IMAGE, mimeType: "application/pdf" });
  const privateImage = await makeMedia({
    kind: MediaKind.IMAGE,
    visibility: MediaVisibility.PRIVATE,
  });

  for (const mediaId of [cv.id, pdf.id, privateImage.id, "does-not-exist", null]) {
    const resolution = await resolveMediaIntent(
      "article-cover",
      { mode: "select", mediaId: mediaId as string | null, legacyUrl: LEGACY },
      null,
    );
    assert.equal(resolution.ok, false, `case id=${String(mediaId)}`);
  }
});

test("preserve with an existing FK keeps the DB relationship and ignores the client legacy URL (update)", async () => {
  const existing = await makeMedia({ kind: MediaKind.ARTICLE_COVER });
  const resolution = await resolveMediaIntent(
    "article-cover",
    { mode: "preserve", mediaId: "client-sent-ignored", legacyUrl: LEGACY },
    existing.id,
  );
  assert.ok(resolution.ok);
  if (!resolution.ok) return;
  assert.equal(resolution.mediaId, existing.id);
  assert.equal(resolution.url, existing.url);
  assert.notEqual(resolution.url, LEGACY, "client legacy URL is ignored");
});

test("select while an existing FK is present swaps the relationship to the new asset", async () => {
  const existing = await makeMedia({ kind: MediaKind.ARTICLE_COVER });
  const replacement = await makeMedia({ kind: MediaKind.GENERAL_IMAGE });

  const resolution = await resolveMediaIntent(
    "article-cover",
    { mode: "select", mediaId: replacement.id, legacyUrl: LEGACY },
    existing.id,
  );
  assert.ok(resolution.ok);
  if (!resolution.ok) return;
  assert.equal(resolution.mediaId, replacement.id);
  assert.equal(resolution.url, replacement.url);
});

test("clear drops both the FK and the URL even when the row currently has one", async () => {
  const existing = await makeMedia({ kind: MediaKind.TEAM_PHOTO });
  const resolution = await resolveMediaIntent(
    "team-photo",
    { mode: "clear", mediaId: existing.id, legacyUrl: LEGACY },
    existing.id,
  );
  assert.ok(resolution.ok);
  if (!resolution.ok) return;
  assert.equal(resolution.mediaId, null);
  assert.equal(resolution.url, null);
});

test("preserve with a now-missing existing FK falls back to the legacy URL text", async () => {
  const bogusId = "preserve-missing-" + SUFFIX;
  const resolution = await resolveMediaIntent(
    "article-cover",
    { mode: "preserve", mediaId: null, legacyUrl: LEGACY },
    bogusId,
  );
  assert.ok(resolution.ok);
  if (!resolution.ok) return;
  assert.equal(resolution.mediaId, null);
  assert.equal(resolution.url, LEGACY);
});

test("team-photo placement uses the same matrix but its own allowed kinds", async () => {
  const photo = await makeMedia({ kind: MediaKind.TEAM_PHOTO });
  const coverOnly = await makeMedia({ kind: MediaKind.ARTICLE_COVER });

  const ok = await resolveMediaIntent(
    "team-photo",
    { mode: "select", mediaId: photo.id, legacyUrl: LEGACY },
    null,
  );
  assert.ok(ok.ok);
  if (!ok.ok) return;
  assert.equal(ok.url, photo.url);

  const rejected = await resolveMediaIntent(
    "team-photo",
    { mode: "select", mediaId: coverOnly.id, legacyUrl: LEGACY },
    null,
  );
  assert.equal(rejected.ok, false);
});