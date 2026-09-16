"use server";

import { headers } from "next/headers";
import { getLocale, getTranslations } from "next-intl/server";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { clientIp, consumeRateLimit } from "@/lib/rate-limit";
import { getSiteName } from "@/lib/site-settings";
import {
  CONFIRM_TOKEN_TTL_MS,
  UNSUBSCRIBE_TOKEN_TTL_MS,
  generateNewsletterToken,
  hashNewsletterToken,
  isTokenExpired,
  newsletterTokenExpiry,
} from "@/lib/newsletter/tokens";
import {
  newsletterBaseUrl,
  sendSubscriptionConfirmationEmail,
} from "@/lib/newsletter/emails";
import {
  performSubscriberUnsubscribe,
  resolveUnsubscribeToken,
} from "@/lib/newsletter/unsubscribe";

/**
 * Public newsletter flows (Phase 15 — double opt-in).
 *
 * `subscribeToNewsletter` is the ONLY public writer on the subscribers table.
 * It performs authoritative server-side validation, per-IP + per-email rate
 * limiting, dedupes against existing rows and always ends at PENDING with a
 * fresh, expiring confirmation token (plus an unsubscribe token so a confirmed
 * subscriber can always leave). `confirmNewsletter` completes the secondary
 * opt-in (single-use token); `unsubscribeNewsletter` is a self-service opt-out
 * that deliberately performs NO mutation on a GET — only within this Server
 * Action. Public flows write no admin audit events and never expose provider
 * or database details to the caller.
 */

export type NewsletterFormState = {
  ok?: boolean;
  message?: string;
  error?: string;
  fieldErrors?: { email?: string };
};

const NEWSLETTER_PER_IP_LIMIT = 10;
const NEWSLETTER_PER_IP_WINDOW_MS = 60 * 60 * 1000;
const NEWSLETTER_PER_EMAIL_LIMIT = 3;
const NEWSLETTER_PER_EMAIL_WINDOW_MS = 24 * 60 * 60 * 1000;

const EMAIL_MAX_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SOURCE_FOOTER = "footer";

type Translate = (key: string, values?: Record<string, string | number | Date>) => string;

/** Normalize: trim whitespace and fold to lowercase (NO dot/plus handling). */
function normalizeEmail(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function parserErrorNearEmail(email: string, t: Translate): NewsletterFormState | null {
  if (!email) return { fieldErrors: { email: t("newsletter.emailRequired") } };
  if (email.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(email)) {
    return { fieldErrors: { email: t("newsletter.emailInvalid") } };
  }
  return null;
}

function isUniqueEmailError(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return false;
  if (error.code !== "P2002") return false;
  const target = (error.meta?.target as string[] | string | undefined) ?? [];
  return (Array.isArray(target) ? target : [target]).includes("email");
}

/**
 * Ensure `email` ends up as a PENDING subscriber carrying a fresh token pair.
 * Returns the recorded row plus the PLAINTEXT tokens (never persisted) that the
 * confirmation email must carry. If the address is already SUBSCRIBED this
 * reports that state so the caller can reply without side effects. Race-safe:
 * a concurrent create that slips past the initial lookup falls back to the
 * update path via the unique-email constraint.
 */
async function pendingSubscriptionFor(email: string): Promise<
  | { ok: false; alreadySubscribed: true }
  | { ok: false; unexpected: true }
  | { ok: true; row: { id: string; email: string }; tokens: { confirmToken: string; unsubscribeToken: string } }
> {
  const existing = await db.subscriber.findUnique({
    where: { email },
    select: { id: true, status: true, consentAt: true },
  });
  if (existing?.status === "SUBSCRIBED") return { ok: false, alreadySubscribed: true };

  const confirmToken = generateNewsletterToken();
  const unsubscribeToken = generateNewsletterToken();
  const now = new Date();
  const data = {
    status: "PENDING" as const,
    // Fresh consent only where a new (or previous, cancelled) subscription is
    // being opened; an existing PENDING row keeps its original consentAt.
    consentAt: existing?.status === "PENDING" ? existing.consentAt : now,
    confirmedAt: null,
    unsubscribedAt: null,
    confirmTokenHash: hashNewsletterToken(confirmToken),
    confirmTokenExpiresAt: newsletterTokenExpiry(CONFIRM_TOKEN_TTL_MS),
    unsubscribeTokenHash: hashNewsletterToken(unsubscribeToken),
    unsubscribeTokenExpiresAt: newsletterTokenExpiry(UNSUBSCRIBE_TOKEN_TTL_MS),
  };

  const tokens = { confirmToken, unsubscribeToken };

  try {
    if (!existing) {
      const created = await db.subscriber.create({
        data: { email, source: SOURCE_FOOTER, ...data },
        select: { id: true },
      });
      return { ok: true, row: { id: created.id, email }, tokens };
    }
    await db.subscriber.update({ where: { id: existing.id }, data, select: { id: true } });
    return { ok: true, row: { id: existing.id, email }, tokens };
  } catch (error) {
    if (!isUniqueEmailError(error)) return { ok: false, unexpected: true };
    // A concurrent request created the row between the lookup and the create.
    // Re-evaluate against the now-existing row (the conflict can only arise on
    // the create path, so this re-check is bounded).
    const fresh = await db.subscriber.findUnique({
      where: { email },
      select: { id: true, status: true, consentAt: true },
    });
    if (!fresh) return { ok: false, unexpected: true };
    if (fresh.status === "SUBSCRIBED") return { ok: false, alreadySubscribed: true };
    await db.subscriber.update({
      where: { id: fresh.id },
      data: { ...data, consentAt: fresh.status === "PENDING" ? fresh.consentAt : now },
      select: { id: true },
    });
    return { ok: true, row: { id: fresh.id, email }, tokens };
  }
}

async function dispatchConfirmationEmail(
  row: { id: string; email: string },
  tokens: { confirmToken: string; unsubscribeToken: string },
  locale = "en",
): Promise<boolean> {
  try {
    const siteName = await getSiteName();
    const base = newsletterBaseUrl();
    const result = await sendSubscriptionConfirmationEmail(
      row.email,
      {
        siteName,
        confirmUrl: `${base}/newsletter/confirm?token=${encodeURIComponent(tokens.confirmToken)}`,
        unsubscribeUrl: `${base}/newsletter/unsubscribe?token=${encodeURIComponent(tokens.unsubscribeToken)}`,
      },
      locale,
    );
    console.info("[newsletter] confirmation email dispatch complete", {
      subscriberId: row.id,
      ok: result.ok,
    });
    return result.ok;
  } catch {
    // Never surfaced to the subscriber and never blocks the persisted state.
    console.error("[newsletter] confirmation email dispatch failed unexpectedly", {
      subscriberId: row.id,
    });
    return false;
  }
}

/** Public subscription (footer form). Server Action bound via useActionState. */
export async function subscribeToNewsletter(
  _prev: NewsletterFormState,
  formData: FormData,
): Promise<NewsletterFormState> {
  const email = normalizeEmail(formData.get("email")?.toString());
  const t = await getTranslations("validation");

  const validation = parserErrorNearEmail(email, t);
  if (validation) return validation;

  const requestHeaders = await headers();
  const ip = clientIp(requestHeaders);

  const ipLimit = consumeRateLimit(`newsletter:ip:${ip}`, {
    limit: NEWSLETTER_PER_IP_LIMIT,
    windowMs: NEWSLETTER_PER_IP_WINDOW_MS,
  });
  if (!ipLimit.ok) {
    return {
      error: t("newsletter.ipLimitError"),
      fieldErrors: { email: t("newsletter.ipLimitField") },
    };
  }

  const emailLimit = consumeRateLimit(`newsletter:email:${email}`, {
    limit: NEWSLETTER_PER_EMAIL_LIMIT,
    windowMs: NEWSLETTER_PER_EMAIL_WINDOW_MS,
  });
  if (!emailLimit.ok) {
    return {
      error: t("newsletter.emailLimitError"),
      fieldErrors: { email: t("newsletter.emailLimitField") },
    };
  }

  const pending = await pendingSubscriptionFor(email);
  if (!pending.ok) {
    if ("alreadySubscribed" in pending && pending.alreadySubscribed) {
      // Non-error, non-enumerating: no row change, no email.
      return { ok: true, message: t("newsletter.alreadySubscribed") };
    }
    return { error: t("newsletter.registerFailed") };
  }

  const emailSent = await dispatchConfirmationEmail(pending.row, pending.tokens, await getLocale());

  return {
    ok: true,
    message: emailSent ? t("newsletter.confirmSent") : t("newsletter.confirmDeferred"),
  };
}

/** Confirm a pending subscription (single-use, expiring link from the email). */
export async function confirmNewsletter(
  _prev: NewsletterFormState,
  formData: FormData,
): Promise<NewsletterFormState> {
  const token = formData.get("token")?.toString()?.trim() ?? "";
  const t = await getTranslations("validation");
  if (!token) return { error: t("newsletter.confirmInvalid") };

  const row = await db.subscriber.findFirst({
    where: { confirmTokenHash: hashNewsletterToken(token) },
    select: { id: true, status: true, confirmTokenExpiresAt: true },
  });

  if (!row) {
    // Unrecognised or already-consumed (cleared on success) link.
    return { ok: true, message: t("newsletter.confirmInvalidUnchanged") };
  }
  if (isTokenExpired(row.confirmTokenExpiresAt)) {
    return { ok: true, message: t("newsletter.confirmExpired") };
  }
  if (row.status === "SUBSCRIBED") {
    return { ok: true, message: t("newsletter.alreadyConfirmed") };
  }
  if (row.status === "UNSUBSCRIBED") {
    return { ok: true, message: t("newsletter.subscriptionUnsubscribed") };
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.subscriber.update({
        where: { id: row.id },
        data: {
          status: "SUBSCRIBED",
          confirmedAt: new Date(),
          // Single-use: clear the confirm token so it can never be replayed.
          confirmTokenHash: null,
          confirmTokenExpiresAt: null,
        },
        select: { id: true },
      });
    });
    console.info("[newsletter] subscription confirmed", { subscriberId: row.id });
    return { ok: true, message: t("newsletter.confirmed") };
  } catch {
    return { error: t("newsletter.confirmFailed") };
  }
}

/** Self-service opt-out. No admin audit (a public action), no mutation on GET. */
export async function unsubscribeNewsletter(
  _prev: NewsletterFormState,
  formData: FormData,
): Promise<NewsletterFormState> {
  const token = formData.get("token")?.toString()?.trim() ?? "";
  const t = await getTranslations("validation");
  if (!token) return { error: t("newsletter.unsubscribeLinkInvalid") };

  // Shared resolver (Phase 23): understands BOTH the subscriber-level token and
  // the per-campaign recipient token, and enforces each token's own expiry.
  const resolved = await resolveUnsubscribeToken(token);
  if (!resolved) return { ok: true, message: t("newsletter.unsubscribeLinkInvalid") };
  if (resolved.status === "UNSUBSCRIBED") {
    return { ok: true, message: t("newsletter.alreadyUnsubscribed") };
  }

  try {
    // The transactional opt-out (subscriber → UNSUBSCRIBED + token pair cleared
    // + every campaign-recipient token invalidated) lives in the shared,
    // framework-free `unsubscribe` module so the DB-backed suite can pin it.
    await performSubscriberUnsubscribe(resolved.subscriberId);
    console.info("[newsletter] subscriber unsubscribed via public link", { subscriberId: resolved.subscriberId });
    return { ok: true, message: t("newsletter.unsubscribed") };
  } catch {
    return { error: t("newsletter.unsubscribeFailed") };
  }
}