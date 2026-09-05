"use server";

import { headers } from "next/headers";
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

const ALREADY_SUBSCRIBED_MESSAGE =
  "This email address is already subscribed to our newsletter.";
const INVALID_LINK_MESSAGE =
  "This link is invalid or has expired. If you no longer wish to receive the newsletter, contact the firm and we will help you manually.";

/** Normalize: trim whitespace and fold to lowercase (NO dot/plus handling). */
function normalizeEmail(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function parserErrorNearEmail(email: string): NewsletterFormState | null {
  if (!email) return { fieldErrors: { email: "Email is required." } };
  if (email.length > EMAIL_MAX_LENGTH || !EMAIL_PATTERN.test(email)) {
    return { fieldErrors: { email: "Please enter a valid email address." } };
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
): Promise<boolean> {
  try {
    const siteName = await getSiteName();
    const base = newsletterBaseUrl();
    const result = await sendSubscriptionConfirmationEmail(row.email, {
      siteName,
      confirmUrl: `${base}/newsletter/confirm?token=${encodeURIComponent(tokens.confirmToken)}`,
      unsubscribeUrl: `${base}/newsletter/unsubscribe?token=${encodeURIComponent(tokens.unsubscribeToken)}`,
    });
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

  const validation = parserErrorNearEmail(email);
  if (validation) return validation;

  const requestHeaders = await headers();
  const ip = clientIp(requestHeaders);

  const ipLimit = consumeRateLimit(`newsletter:ip:${ip}`, {
    limit: NEWSLETTER_PER_IP_LIMIT,
    windowMs: NEWSLETTER_PER_IP_WINDOW_MS,
  });
  if (!ipLimit.ok) {
    return {
      error: "Too many subscription attempts from your network. Please try again in a little while.",
      fieldErrors: { email: "Rate limit reached for your network." },
    };
  }

  const emailLimit = consumeRateLimit(`newsletter:email:${email}`, {
    limit: NEWSLETTER_PER_EMAIL_LIMIT,
    windowMs: NEWSLETTER_PER_EMAIL_WINDOW_MS,
  });
  if (!emailLimit.ok) {
    return {
      error: "Too many subscription attempts for this email address. Please try again later.",
      fieldErrors: { email: "Rate limit reached for this email address." },
    };
  }

  const pending = await pendingSubscriptionFor(email);
  if (!pending.ok) {
    if ("alreadySubscribed" in pending && pending.alreadySubscribed) {
      // Non-error, non-enumerating: no row change, no email.
      return { ok: true, message: ALREADY_SUBSCRIBED_MESSAGE };
    }
    return { error: "The subscription could not be registered. Please try again shortly." };
  }

  const emailSent = await dispatchConfirmationEmail(pending.row, pending.tokens);

  return {
    ok: true,
    message: emailSent
      ? "Thank you — please check your inbox to confirm your subscription."
      : "Your subscription is registered, but the confirmation email could not be sent right now. Please try again shortly or contact the firm.",
  };
}

/** Confirm a pending subscription (single-use, expiring link from the email). */
export async function confirmNewsletter(
  _prev: NewsletterFormState,
  formData: FormData,
): Promise<NewsletterFormState> {
  const token = formData.get("token")?.toString()?.trim() ?? "";
  if (!token) return { error: "This confirmation link is invalid or has expired." };

  const row = await db.subscriber.findFirst({
    where: { confirmTokenHash: hashNewsletterToken(token) },
    select: { id: true, status: true, confirmTokenExpiresAt: true },
  });

  if (!row) {
    // Unrecognised or already-consumed (cleared on success) link.
    return { ok: true, message: "This confirmation link is invalid or has expired. Your subscription status is unchanged." };
  }
  if (isTokenExpired(row.confirmTokenExpiresAt)) {
    return { ok: true, message: "This confirmation link has expired. Please subscribe again to receive a fresh confirmation email." };
  }
  if (row.status === "SUBSCRIBED") {
    return { ok: true, message: "You're already confirmed — thank you for subscribing." };
  }
  if (row.status === "UNSUBSCRIBED") {
    return { ok: true, message: "This subscription was unsubscribed. Use the newsletter form on the site to subscribe again." };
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
    return { ok: true, message: "Subscription confirmed. Thank you — you're on the list." };
  } catch {
    return { error: "We couldn't confirm your subscription right now. Please try again." };
  }
}

/** Self-service opt-out. No admin audit (a public action), no mutation on GET. */
export async function unsubscribeNewsletter(
  _prev: NewsletterFormState,
  formData: FormData,
): Promise<NewsletterFormState> {
  const token = formData.get("token")?.toString()?.trim() ?? "";
  if (!token) return { error: INVALID_LINK_MESSAGE };

  const row = await db.subscriber.findFirst({
    where: { unsubscribeTokenHash: hashNewsletterToken(token) },
    select: { id: true, status: true, unsubscribeTokenExpiresAt: true },
  });

  if (!row) return { ok: true, message: INVALID_LINK_MESSAGE };
  if (isTokenExpired(row.unsubscribeTokenExpiresAt)) {
    return { ok: true, message: INVALID_LINK_MESSAGE };
  }
  if (row.status === "UNSUBSCRIBED") {
    return { ok: true, message: "You're already unsubscribed from the newsletter." };
  }

  try {
    await db.$transaction(async (tx) => {
      await tx.subscriber.update({
        where: { id: row.id },
        data: {
          status: "UNSUBSCRIBED",
          unsubscribedAt: new Date(),
          // Invalidate the whole token pair: every public link dies with the
          // opt-out and any future re-subscription restarts double opt-in.
          confirmTokenHash: null,
          confirmTokenExpiresAt: null,
          unsubscribeTokenHash: null,
          unsubscribeTokenExpiresAt: null,
        },
        select: { id: true },
      });
    });
    console.info("[newsletter] subscriber unsubscribed via public link", { subscriberId: row.id });
    return { ok: true, message: "You've been unsubscribed from the newsletter." };
  } catch {
    return { error: "We couldn't process your unsubscribe right now. Please try again." };
  }
}