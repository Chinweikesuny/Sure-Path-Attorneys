/**
 * Campaign email rendering (Phase 23).
 *
 * Converts a campaign's markdown body into (a) sanitized HTML for the HTML
 * part of the message and (b) a plaintext fallback for mail clients that only
 * render text. The pipeline is intentionally framework-free (no `server-only`,
 * no Next imports) so the node test suite can exercise it directly — matching
 * the `env/validate.ts` convention. It is only ever imported by server modules
 * in production; nothing client-side reaches it.
 *
 *   markdown -> remark-parse -> remark-gfm -> remark-rehype -> rehype-sanitize
 *            -> rehype-stringify  (HTML)
 *   markdown -> strip markdown syntax                            (plaintext)
 *
 * Security: `rehype-sanitize` uses its default schema which strips scripts,
 * event handlers, `javascript:` URLs, <style>/<link> and unknown elements, so
 * the emitted HTML is safe to embed in an email. Sanitization runs BEFORE
 * stringification, so no raw executable HTML ever reaches the transport.
 */

import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeSanitize from "rehype-sanitize";
import rehypeStringify from "rehype-stringify";

export type RenderedCampaign = {
  html: string;
  text: string;
};

export type CampaignEmailMessage = {
  subject: string;
  text: string;
  html: string;
};

const BRAND = "Sure Path Attorneys";

/**
 * A minimal, self-contained markdown-to-HTML renderer built on the exact
 * unified toolchain the app already uses for article content. Returns the
 * sanitized HTML string plus a stripped plaintext representation.
 */
export async function renderCampaignBody(markdown: string): Promise<RenderedCampaign> {
  const file = await unified()
    .use(remarkParse)
    .use(remarkGfm)
    .use(remarkRehype, { allowDangerousHtml: false })
    .use(rehypeSanitize)
    .use(rehypeStringify)
    .process(markdown);

  const html = String(file);

  // Plaintext fallback: drop code fences/backticks, images and link syntax so
  // text-only clients still read a sensible version. Inline HTML is removed.
  const text = markdown
    .replace(/```[\s\S]*?```/g, (block) =>
      block.replace(/^```.*$/gm, "").replace(/^/gm, "").trim(),
    )
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/_([^_\n]+)_/g, "$1")
    .replace(/(^|\s)\*([^*\s][^*\n]*)\*(?=\s|$)/g, "$1$2")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/<[^>]+>/g, "")
    .replace(/^\s*[-*+]\s+/gm, "• ")
    .replace(/^\s*\d+\.\s+/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { html, text };
}

/**
 * Build the full campaign message (subject, sanitized HTML, plaintext) with a
 * tokenized unsubscribe link in both parts. Pure and framework-free: unit
 * tests can assert the HTML/plaintext pairing and the link placement.
 */
export function buildCampaignMessage(
  rendered: RenderedCampaign,
  subject: string,
  unsubscribeUrl: string,
): CampaignEmailMessage {
  const html = `<!doctype html><html><body style="font-family:Georgia,serif;color:#1c1a17;line-height:1.6">${rendered.html}<hr style="border:none;border-top:1px solid #e2daca;margin:32px 0"><p style="font-size:13px;color:#7a7468">You are receiving this because you subscribe to the ${BRAND} newsletter.<br><a href="${unsubscribeUrl}">Unsubscribe</a> from future newsletters.</p></body></html>`;
  const text = `${rendered.text}\n\nYou are receiving this because you subscribe to the ${BRAND} newsletter.\nUnsubscribe: ${unsubscribeUrl}`;
  return { subject, text, html };
}

/**
 * Assemble the same message a real send would produce (Phase 24) for the admin
 * email-preview surface. Renders + sanitizes the body through the canonical
 * pipeline and embeds a literal `preview` token placeholder — no real token is
 * minted. Framework-free and pure so the node suite can pin the output.
 */
export async function buildCampaignPreviewMessage(
  markdown: string,
  subject: string,
  baseUrl: string,
): Promise<CampaignEmailMessage> {
  const rendered = await renderCampaignBody(markdown);
  const unsubscribeUrl = `${baseUrl}/newsletter/unsubscribe?token=preview`;
  return buildCampaignMessage(rendered, subject, unsubscribeUrl);
}