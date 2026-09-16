/**
 * Public unsubscribe flow — shared resolver + opt-out (Phase 23).
 *
 * Framework-free (no `server-only`, no Next imports) so the public page and the
 * Server Action consume ONE resolver, and the DB-backed suite can pin the whole
 * flow. Resolution never returns plaintext token material or subscriber email
 * addresses — only the subscriber id and status the UI needs. Token expiry is
 * enforced here, before any mutation decision.
 *
 * Security semantics preserved:
 *   - GET stays read-only (the page only calls `resolveUnsubscribeToken`).
 *   - Mutation happens ONLY in `performSubscriberUnsubscribe`, invoked from the
 *     Server Action.
 *   - Opting out clears the subscriber token pair in the same transaction.
 */

import { db } from "@/lib/db";
import { SubscriberStatus } from "@prisma/client";
import { hashNewsletterToken, isTokenExpired } from "@/lib/newsletter/tokens";

/** Minimum info the public page and the unsubscribe action need. */
export type ResolvedUnsubscribe = {
  subscriberId: string;
  status: SubscriberStatus;
};

/**
 * Resolve a plaintext subscriber unsubscribe token. Expired tokens resolve to
 * `null` regardless of source. Returns the minimum, PII-free information
 * (never the plaintext token or the subscriber email).
 */
export async function resolveUnsubscribeToken(
  token: string,
): Promise<ResolvedUnsubscribe | null> {
  const hash = hashNewsletterToken(token);

  const subscriber = await db.subscriber.findFirst({
    where: { unsubscribeTokenHash: hash },
    select: { id: true, status: true, unsubscribeTokenExpiresAt: true },
  });
  if (subscriber) {
    if (isTokenExpired(subscriber.unsubscribeTokenExpiresAt)) return null;
    return { subscriberId: subscriber.id, status: subscriber.status };
  }

  return null;
}

/**
 * The transactional opt-out body shared by the Server Action and the DB tests.
 * Flips the subscriber to UNSUBSCRIBED and clears the subscriber token pair —
 * atomically.
 */
export async function performSubscriberUnsubscribe(subscriberId: string): Promise<void> {
  await db.$transaction(async (tx) => {
    await tx.subscriber.update({
      where: { id: subscriberId },
      data: {
        status: "UNSUBSCRIBED",
        unsubscribedAt: new Date(),
        confirmTokenHash: null,
        confirmTokenExpiresAt: null,
        unsubscribeTokenHash: null,
        unsubscribeTokenExpiresAt: null,
      },
      select: { id: true },
    });
  });
}