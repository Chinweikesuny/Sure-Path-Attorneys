/**
 * Public unsubscribe flow — shared resolver + opt-out (Phase 23).
 *
 * Framework-free (no `server-only`, no Next imports) so the public page and the
 * Server Action consume ONE resolver, and the DB-backed suite can pin the whole
 * flow. Resolution never returns plaintext token material or subscriber email
 * addresses — only the subscriber id and status the UI needs. Token expiry
 * (subscriber-level or per-campaign recipient) is enforced here, before any
 * mutation decision.
 *
 * Security semantics preserved:
 *   - GET stays read-only (the page only calls `resolveUnsubscribeToken`).
 *   - Mutation happens ONLY in `performSubscriberUnsubscribe`, invoked from the
 *     Server Action — so a campaign-recipient token reaches the opt-out form
 *     even though it is not stored in `Subscriber.unsubscribeTokenHash`.
 *   - Opting out invalidates BOTH the subscriber token pair and every
 *     per-campaign recipient token in the same transaction.
 */

import { db } from "@/lib/db";
import { SubscriberStatus } from "@prisma/client";
import {
  generateNewsletterToken,
  hashNewsletterToken,
  isTokenExpired,
} from "@/lib/newsletter/tokens";

/** Minimum info the public page and the unsubscribe action need. */
export type ResolvedUnsubscribe = {
  subscriberId: string;
  /** `null` when resolved via a campaign-recipient token. */
  status: SubscriberStatus | null;
};

/**
 * Resolve a plaintext unsubscribe token. The subscriber token is tried first;
 * if it does not match, the per-campaign recipient token is tried. Expired
 * tokens resolve to `null` regardless of source. Returns the minimum,
 * PII-free information (never the plaintext token or the subscriber email).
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

  const recipient = await db.campaignRecipient.findFirst({
    where: { unsubscribeTokenHash: hash },
    select: { subscriberId: true, unsubscribeTokenExpiresAt: true },
  });
  if (recipient) {
    if (isTokenExpired(recipient.unsubscribeTokenExpiresAt)) return null;
    return { subscriberId: recipient.subscriberId, status: null };
  }

  return null;
}

/**
 * Invalidate every per-campaign unsubscribe token belonging to a subscriber.
 * Called (transactionally, when a `tx` client is supplied) by the public opt-out
 * and the admin unsubscribe flow so opting out also kills campaign-recipient
 * tokens. Framework-free so the DB-backed suite can pin the semantics.
 */
export async function invalidateSubscriberCampaignTokens(
  subscriberId: string,
  client: Pick<typeof db, "campaignRecipient"> = db,
): Promise<void> {
  await client.campaignRecipient.updateMany({
    where: { subscriberId },
    data: {
      unsubscribeTokenHash: hashNewsletterToken(generateNewsletterToken()),
      unsubscribeTokenExpiresAt: new Date(0),
    },
  });
}

/**
 * The transactional opt-out body shared by the Server Action and the DB tests.
 * Flips the subscriber to UNSUBSCRIBED, clears the subscriber token pair, and
 * invalidates every campaign-recipient token — atomically.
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
    await invalidateSubscriberCampaignTokens(subscriberId, tx);
  });
}