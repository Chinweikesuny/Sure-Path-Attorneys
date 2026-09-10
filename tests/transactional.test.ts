import { after, test } from "node:test";
import assert from "node:assert/strict";
import {
  buildCampaignMessage,
  buildCampaignPreviewMessage,
  renderCampaignBody,
  type RenderedCampaign,
} from "@/lib/email/campaign-render";
import { productionSiteUrlError } from "@/lib/email/campaign-engine";

/**
 * Phase 23 — transactional email + rendering (framework-free).
 *
 * Pins the HTML-capable campaign email pipeline without touching the network
 * or a provider: `renderCampaignBody` sanitizes markdown into safe HTML plus a
 * plaintext fallback, `buildCampaignMessage` assembles the full message with a
 * tokenized unsubscribe link, the mandatory production site URL guard
 * rejects missing/placeholder origins, and `buildCampaignPreviewMessage`
 * (Phase 24) produces the as-sent message for the admin preview with a
 * placeholder `preview` token. The `EmailMessage.html?` forwarding to
 * the transport is a thin, type-only addition on the existing `sendEmail`
 * path and is exercised through the engine's mocked-transport suite
 * (`tests/campaign.test.ts`).
 */

const ORIGINAL_SITE_URL = process.env.NEXT_PUBLIC_SITE_URL;

after(() => {
  if (ORIGINAL_SITE_URL === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
  else process.env.NEXT_PUBLIC_SITE_URL = ORIGINAL_SITE_URL;
});

test("renderCampaignBody converts markdown to sanitized HTML and a plaintext fallback", async () => {
  const rendered = await renderCampaignBody(
    "# January Update\n\nRead [our note](https://surepath.ng/note). Keep the **bold**.",
  );

  assert.match(rendered.html, /<h1>January Update<\/h1>/);
  assert.match(rendered.html, /<strong>bold<\/strong>/);
  assert.match(rendered.html, /href="https:\/\/surepath\.ng\/note"/);
  // Plaintext fallback drops the markdown syntax but keeps the words.
  assert.match(rendered.text, /January Update/);
  assert.match(rendered.text, /our note/);
  assert.match(rendered.text, /bold/);
  assert.ok(!rendered.text.includes("**"), "no markdown emphasis symbols in plaintext");
});

test("renderCampaignBody strips scripts, event handlers and unknown elements from HTML", async () => {
  const rendered = await renderCampaignBody(
    "<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\n[a](javascript:alert(1))\n\n<iframe>x</iframe>",
  );

  assert.ok(!rendered.html.includes("<script"), "no script element survives");
  assert.ok(!rendered.html.includes("onerror"), "no event handler survives");
  assert.ok(!rendered.html.includes("javascript:"), "no javascript: URL survives");
  assert.ok(!rendered.html.includes("<iframe"), "no iframe survives");
});

test("buildCampaignMessage embeds a tokenized unsubscribe link in HTML and plaintext", () => {
  const rendered: RenderedCampaign = { html: "<p>Hello</p>", text: "Hello" };
  const message = buildCampaignMessage(
    rendered,
    "October update",
    "https://surepath.ng/newsletter/unsubscribe?token=abc123",
  );

  assert.equal(message.subject, "October update");
  assert.match(message.html, /<a href="https:\/\/surepath\.ng\/newsletter\/unsubscribe\?token=abc123">Unsubscribe<\/a>/);
  assert.match(message.text, /Unsubscribe: https:\/\/surepath\.ng\/newsletter\/unsubscribe\?token=abc123/);
  assert.ok(message.html.startsWith("<!doctype html>"));
});

test("productionSiteUrlError rejects a missing NEXT_PUBLIC_SITE_URL", () => {
  delete process.env.NEXT_PUBLIC_SITE_URL;
  const error = productionSiteUrlError();
  assert.ok(error, "expected an error when the site URL is unset");
  assert.match(error ?? "", /configured|set/i);
});

test("productionSiteUrlError rejects the known example placeholder URL", () => {
  process.env.NEXT_PUBLIC_SITE_URL = "https://surepathattorneys.example";
  const error = productionSiteUrlError();
  assert.ok(error, "placeholder URL must be rejected");
  assert.match(error ?? "", /example placeholder/i);
});

test("productionSiteUrlError rejects localhost and generic .example origins", () => {
  process.env.NEXT_PUBLIC_SITE_URL = "http://localhost:3000";
  assert.ok(productionSiteUrlError(), "localhost must be rejected");

  process.env.NEXT_PUBLIC_SITE_URL = "https://anything.example";
  assert.ok(productionSiteUrlError(), "any .example domain must be rejected");
});

test("productionSiteUrlError rejects malformed URLs and non-http(s) protocols", () => {
  process.env.NEXT_PUBLIC_SITE_URL = "not a url";
  assert.ok(productionSiteUrlError(), "malformed URL must be rejected");

  process.env.NEXT_PUBLIC_SITE_URL = "ftp://surepath.ng";
  assert.ok(productionSiteUrlError(), "non-http(s) protocol must be rejected");
});

test("productionSiteUrlError accepts a real https origin", () => {
  process.env.NEXT_PUBLIC_SITE_URL = "https://surepath.ng";
  assert.equal(productionSiteUrlError(), null);
});

test("buildCampaignPreviewMessage assembles the as-sent message with a placeholder preview token", async () => {
  const message = await buildCampaignPreviewMessage(
    "# March Update\n\nRead [the note](https://surepath.ng/n).",
    "March Update",
    "https://surepath.ng",
  );

  assert.equal(message.subject, "March Update");
  assert.ok(message.html.startsWith("<!doctype html>"));
  assert.match(message.html, /<h1>March Update<\/h1>/);
  assert.match(message.html, /newsletter\/unsubscribe\?token=preview/);
  assert.match(message.text, /Unsubscribe: https:\/\/surepath\.ng\/newsletter\/unsubscribe\?token=preview/);
  assert.ok(message.text.includes("Sure Path Attorneys"), "plaintext carries the brand footer");
});

test("buildCampaignPreviewMessage sanitizes untrusted content before embedding", async () => {
  const message = await buildCampaignPreviewMessage(
    "<script>alert(1)</script>\n\n[a](javascript:alert(1))",
    "Preview",
    "https://surepath.ng",
  );

  assert.ok(!message.html.includes("<script"), "no script element survives");
  assert.ok(!message.html.includes("javascript:"), "no javascript: URL survives");
  assert.ok(!message.text.includes("<script"), "plaintext strips inline HTML");
});