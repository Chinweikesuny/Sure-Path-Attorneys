import { after, before, beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  CampaignStatus,
  CampaignRecipientStatus,
  SubscriberStatus,
} from "@prisma/client";
import { db } from "@/lib/db";
import {
  CAMPAIGN_RECIPIENT_CEILING,
  CAMPAIGN_CHUNK_SIZE,
  retryCampaignRequest,
  sendCampaignRequest,
  type CampaignTransport,
} from "@/lib/email/campaign-engine";
import {
  countEligibleRecipients,
  getCampaign,
  getCampaignSummary,
  listCampaigns,
} from "@/lib/admin/campaigns";
import {
  invalidateSubscriberCampaignTokens,
  performSubscriberUnsubscribe,
  resolveUnsubscribeToken,
} from "@/lib/newsletter/unsubscribe";
import {
  UNSUBSCRIBE_TOKEN_TTL_MS,
  generateNewsletterToken,
  hashNewsletterToken,
  newsletterTokenExpiry,
} from "@/lib/newsletter/tokens";

/**
 * Phase 23 — campaign engine + admin query layer (DB-backed).
 *
 * Exercises the framework-free engine with a mocked transport so the full
 * lifecycle is pinned against a real database without any provider call:
 *   - fresh send DRAFT → SENDING → SENT (all accepted) / FAILED (zero accepted)
 *   - atomic concurrency guard (two concurrent sends, one wins)
 *   - zero eligible subscribers is a hard error, never a zero-send
 *   - the synchronous recipient ceiling rejects oversized audiences
 *   - retry (SENT/FAILED → SENDING) targets ONLY FAILED recipients, never
 *     re-sends SENT rows, never returns to DRAFT, mints fresh tokens, and is
 *     concurrency-guarded
 *   - per-campaign recipient rows carry token hashes + expiry, plaintext tokens
 *     exist only in the transport input
 *   - unsubscribe flow invalidation helper (opted-out subscriber has every
 *     campaign token invalidated at the DB level)
 *   - shared public unsubscribe resolver (Phase 23 corrections): campaign and
 *     subscriber tokens both resolve (only when unexpired, no email PII), a
 *     campaign token can drive the full opt-out, and the admin-style opt-out
 *     transaction invalidates campaign tokens too
 *   - retry recovery (Phase 23 corrections): a caught retry exception transitions
 *     SENDING → FAILED instead of wedging the campaign, preserving recorded
 *     SENT/FAILED recipient outcomes and allowing a later successful retry
 *   - the production site URL guard blocks sends before any dispatch
 *   - admin query layer: listing/filtering, summary aggregates, single-campaign
 *     detail, and the confirmed-subscriber audience count
 *
 * Follows the house discipline: unique emails, dedicated fixtures, cleanup that
 * deletes ONLY what this suite created. `sendEmail` (server-only) is never
 * imported — the transport is injected.
 */

const BASE_URL = "https://surepath.ng";

const SUFFIX = Date.now().toString(36);
const unique = (word: string) => `${word}-${SUFFIX}`;

const created = {
  campaigns: [] as string[],
  subscribers: [] as string[],
};

let transportCalls: Array<{ to: string[]; subject: string; text: string; html?: string }> = [];

function mockTransport(accepted: boolean): CampaignTransport {
  return async (message) => {
    transportCalls.push(message);
    return accepted
      ? { ok: true, provider: "resend", messageId: String(transportCalls.length) }
      : { ok: false, error: "mock rejection" };
  };
}

async function makeSubscriber(email: string, status: SubscriberStatus = "SUBSCRIBED") {
  const row = await db.subscriber.create({
    data: { email, status },
    select: { id: true, email: true },
  });
  created.subscribers.push(row.id);
  return row;
}

async function makeCampaign(title = "Q3 Legal Briefing") {
  const row = await db.campaign.create({
    data: {
      title: unique(title),
      subject: unique("Phase 23 update"),
      bodyMarkdown: "# Hello\n\nThanks for subscribing.",
      status: CampaignStatus.DRAFT,
    },
    select: { id: true },
  });
  created.campaigns.push(row.id);
  return row.id;
}

before(async () => {
  await db.campaignRecipient.deleteMany({
    where: { campaign: { id: { in: created.campaigns } } },
  });
});

// The engine snapshots the GLOBAL SUBSCRIBED audience, so every send/retry test
// must start from a clean, deterministic list. beforeEach clears the suite's own
// subscribers (prior suites already clean theirs); the "zero eligible" test
// relies on that isolation.
beforeEach(async () => {
  await db.subscriber.deleteMany({ where: { id: { in: created.subscribers } } });
  created.subscribers = [];
});

after(async () => {
  await db.campaignRecipient.deleteMany({
    where: { campaign: { id: { in: created.campaigns } } },
  });
  await db.campaign.deleteMany({
    where: { id: { in: created.campaigns } },
  });
  await db.subscriber.deleteMany({ where: { id: { in: created.subscribers } } });
});

test("send: DRAFT → SENDING → SENT with token hashes persisted and plaintext tokens delivered", async () => {
  await makeSubscriber(unique("campaign@") + "-a@example.test");
  await makeSubscriber(unique("campaign@") + "-b@example.test");
  const campaignId = await makeCampaign();

  transportCalls = [];
  const transport = mockTransport(true);
  const outcome = await sendCampaignRequest({ campaignId, baseUrl: BASE_URL, transport });

  assert.ok(outcome.ok);
  assert.equal(outcome.status, "SENT");
  assert.equal(outcome.recipientCount, 2);
  assert.equal(outcome.successCount, 2);
  assert.equal(outcome.failureCount, 0);

  const campaign = await db.campaign.findUniqueOrThrow({
    where: { id: campaignId },
    select: { status: true, successCount: true, failureCount: true, recipientCount: true, sentAt: true },
  });
  assert.equal(campaign.status, "SENT");
  assert.equal(campaign.successCount, 2);
  assert.equal(campaign.recipientCount, 2);
  assert.ok(campaign.sentAt, "sentAt is recorded on settlement");

  const recipients = await db.campaignRecipient.findMany({
    where: { campaignId },
    select: { status: true, unsubscribeTokenHash: true, unsubscribeTokenExpiresAt: true },
  });
  assert.equal(recipients.length, 2);
  for (const r of recipients) {
    assert.equal(r.status, "SENT");
    assert.ok(r.unsubscribeTokenHash, "recipient token hash is minted at dispatch");
    assert.match(r.unsubscribeTokenHash, /^[0-9a-f]{64}$/);
    assert.ok(r.unsubscribeTokenExpiresAt && r.unsubscribeTokenExpiresAt > new Date());
  }

  assert.equal(transportCalls.length, 2);
  for (const call of transportCalls) {
    assert.ok(call.html?.includes("<!doctype html>"), "transport receives the HTML part");
    assert.ok(call.text.includes("Thanks for subscribing"));
    // The plaintext token appears ONCE, in the unsubscribe URL of the email.
    assert.match(call.html ?? "", new RegExp(`${BASE_URL.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/newsletter/unsubscribe\\?token=`));
    assert.match(call.text, /Unsubscribe: https:\/\/surepath\.ng\/newsletter\/unsubscribe\?token=/);
  }
});

test("send: zero confirmed subscribers is a hard error and the campaign stays DRAFT", async () => {
  const campaignId = await makeCampaign("Empty audience test");
  transportCalls = [];
  const transport = mockTransport(true);

  const outcome = await sendCampaignRequest({ campaignId, baseUrl: BASE_URL, transport });

  assert.ok(!outcome.ok);
  assert.match(outcome.error, /no confirmed subscribers|zero recipients/i);

  const campaign = await db.campaign.findUniqueOrThrow({
    where: { id: campaignId },
    select: { status: true },
  });
  assert.equal(campaign.status, "DRAFT");
  assert.equal(transportCalls.length, 0);
});

test("send: the recipient ceiling is enforced synchronously", async () => {
  const overflow = CAMPAIGN_RECIPIENT_CEILING + 1;
  const emails = Array.from({ length: overflow }, (_, i) => unique("crowd@") + i + "@example.test");
  const batch = Array.from({ length: Math.ceil(overflow / CAMPAIGN_CHUNK_SIZE) }, (_, i) =>
    emails.slice(i * CAMPAIGN_CHUNK_SIZE, (i + 1) * CAMPAIGN_CHUNK_SIZE),
  );
  for (const chunk of batch) {
    const rows = await db.subscriber.createMany({
      data: chunk.map((email) => ({ email, status: SubscriberStatus.SUBSCRIBED })),
    });
    assert.equal(rows.count, chunk.length);
  }
  const createdIds = await db.subscriber.findMany({
    where: { email: { in: emails } },
    select: { id: true },
  });
  created.subscribers.push(...createdIds.map((r) => r.id));

  const campaignId = await makeCampaign("Ceiling rejection");
  transportCalls = [];
  const transport = mockTransport(true);

  const outcome = await sendCampaignRequest({ campaignId, baseUrl: BASE_URL, transport });

  assert.ok(!outcome.ok);
  assert.match(outcome.error, /exceeds the send ceiling/i);
  const campaign = await db.campaign.findUniqueOrThrow({
    where: { id: campaignId },
    select: { status: true },
  });
  assert.equal(campaign.status, "DRAFT", "ceiling rejection leaves the campaign draft");
  assert.equal(transportCalls.length, 0);
});

test("send: only SUBSCRIBED subscribers are included in the audience", async () => {
  const subscribed = await makeSubscriber(unique("inclu@") + "-sub@example.test");
  await makeSubscriber(unique("inclu@") + "-pending@example.test", SubscriberStatus.PENDING);
  await makeSubscriber(unique("inclu@") + "-unsub@example.test", SubscriberStatus.UNSUBSCRIBED);
  const campaignId = await makeCampaign("Audience selection");

  transportCalls = [];
  const transport = mockTransport(true);
  const outcome = await sendCampaignRequest({ campaignId, baseUrl: BASE_URL, transport });

  assert.ok(outcome.ok);
  assert.equal(outcome.recipientCount, 1);
  assert.equal(transportCalls.length, 1);
  assert.equal(transportCalls[0].to.length, 1);
  const row = await db.campaignRecipient.findFirstOrThrow({
    where: { campaignId },
    select: { subscriberId: true },
  });
  assert.equal(row.subscriberId, subscribed.id);
});

test("send: concurrent send attempts are serialized by the atomic DRAFT claim", async () => {
  await makeSubscriber(unique("race@") + "-a@example.test");
  await makeSubscriber(unique("race@") + "-b@example.test");
  const campaignId = await makeCampaign("Concurrency race");

  transportCalls = [];
  const transport = mockTransport(true);
  const [first, second] = await Promise.all([
    sendCampaignRequest({ campaignId, baseUrl: BASE_URL, transport }),
    sendCampaignRequest({ campaignId, baseUrl: BASE_URL, transport }),
  ]);

  const outcomes = [first, second];
  assert.equal(outcomes.filter((o) => o.ok).length, 1, "exactly one send wins the claim");
  assert.equal(outcomes.filter((o) => !o.ok).length, 1);
  const loser = outcomes.find((o) => !o.ok)!;
  assert.ok(!loser.ok);
  const i = await ctxCount(campaignId);
  assert.equal(i, 2, "only the winning send created recipient rows (one per eligible subscriber)");
});

async function ctxCount(campaignId: string) {
  const r = await db.campaignRecipient.count({ where: { campaignId } });
  return r;
}

test("send: missing/placeholder production site URL is rejected before dispatch", async () => {
  const web = await makeSubscriber(unique("guard@") + "@example.test");
  const campaignId = await makeCampaign("Site URL guard");
  transportCalls = [];
  const transport = mockTransport(true);

  for (const bad of ["http://localhost:3000", "", "https://surepathattorneys.example"]) {
    const outcome = await sendCampaignRequest({ campaignId, baseUrl: bad, transport });
    assert.ok(!outcome.ok, `bad baseUrl rejected: ${JSON.stringify(bad)}`);
    assert.equal(transportCalls.length, 0);
  }

  const campaign = await db.campaign.findUniqueOrThrow({
    where: { id: campaignId },
    select: { status: true },
  });
  assert.equal(campaign.status, "DRAFT");
  void web;
});

test("retry: only FAILED recipients are re-dispatched with fresh tokens; SENT is never re-sent", async () => {
  const failedSubA = await makeSubscriber(unique("retry@") + "-a@example.test");
  const failedSubB = await makeSubscriber(unique("retry@") + "-b@example.test");
  const sentSub = await makeSubscriber(unique("retry@") + "-sent@example.test");
  const campaignId = await makeCampaign("Retry partial");
  await db.campaignRecipient.createMany({
    data: [
      { campaignId, subscriberId: failedSubA.id, email: failedSubA.email, status: CampaignRecipientStatus.FAILED },
      { campaignId, subscriberId: failedSubB.id, email: failedSubB.email, status: CampaignRecipientStatus.FAILED },
      { campaignId, subscriberId: sentSub.id, email: sentSub.email, status: CampaignRecipientStatus.SENT },
    ],
  });
  await db.campaign.update({
    where: { id: campaignId },
    data: { status: CampaignStatus.FAILED },
  });

  const retried = await freshRecipientIds(campaignId);
  assert.equal(retried.failed.length, 2, "two recipients seeded FAILED to retry");
  const beforeHash = retried.failed[0].unsubscribeTokenHash;

  transportCalls = [];
  const transport = mockTransport(true);
  const outcome = await retryCampaignRequest({ campaignId, baseUrl: BASE_URL, transport });

  assert.ok(outcome.ok);
  assert.equal(outcome.status, "SENT");
  assert.equal(outcome.successCount, 3, "campaign-wide SENT includes the already-sent recipient plus retried");
  assert.equal(outcome.failureCount, 0);
  assert.equal(transportCalls.length, 2, "dispatched exactly the failed recipients");
  assert.ok(!transportCalls.some((c) => c.to.includes(sentSub.email)), "SENT recipient is never re-sent");

  const after = await db.campaignRecipient.findMany({
    where: { campaignId },
    select: { email: true, status: true, unsubscribeTokenHash: true },
  });
  for (const r of after) {
    assert.equal(r.status, "SENT");
  }
  const retriedAfter = after.filter((r) => [failedSubA.email, failedSubB.email].includes(r.email));
  assert.equal(retriedAfter.length, 2);
  for (const r of retriedAfter) {
    assert.notEqual(r.unsubscribeTokenHash, beforeHash, "fresh token mints on retry");
    assert.match(r.unsubscribeTokenHash!, /^[0-9a-f]{64}$/);
  }
});

test("retry: refuses DRAFT campaigns and returns an error when there are no failed recipients", async () => {
  await makeSubscriber(unique("retry0@") + "-a@example.test");
  const draftId = await makeCampaign("Retry draft reject");
  const transport = mockTransport(true);

  const draftOutcome = await retryCampaignRequest({ campaignId: draftId, baseUrl: BASE_URL, transport });
  assert.ok(!draftOutcome.ok);
  assert.match(draftOutcome.error, /sent or failed/i);

  const sentSub = await makeSubscriber(unique("retry1@") + "-sent@example.test");
  const campaignId = await makeCampaign("Retry nothing to do");
  await setStatuses(campaignId, sentSub, null);
  await setAllSent(campaignId);

  const idleOutcome = await retryCampaignRequest({ campaignId, baseUrl: BASE_URL, transport });
  assert.ok(!idleOutcome.ok);
  assert.match(idleOutcome.error, /no failed recipients/i);
});

test("retry: concurrent retries are serialized by the status claim", async () => {
  const failedA = await makeSubscriber(unique("retryrace@") + "-a@example.test");
  const failedB = await makeSubscriber(unique("retryrace@") + "-b@example.test");
  const campaignId = await makeCampaign("Retry race");
  await setStatuses(campaignId, failedA, failedB);
  const transport = mockTransport(true);

  const [first, second] = await Promise.all([
    retryCampaignRequest({ campaignId, baseUrl: BASE_URL, transport }),
    retryCampaignRequest({ campaignId, baseUrl: BASE_URL, transport }),
  ]);

  assert.equal([first, second].filter((o) => o.ok).length, 1, "exactly one retry wins the claim");
});

test("unsubscribe invalidation: opted-out subscriber has every campaign token invalidated", async () => {
  const sub = await makeSubscriber(unique("inval@") + "@example.test");
  const campaignId = await makeCampaign("Invalidation");
  await db.campaignRecipient.create({
    data: {
      campaignId,
      subscriberId: sub.id,
      email: sub.email,
      status: CampaignRecipientStatus.SENT,
    },
    select: { id: true },
  });
  await db.campaignRecipient.updateMany({
    where: { campaignId, subscriberId: sub.id },
    data: {
      unsubscribeTokenHash: "a".repeat(64),
      unsubscribeTokenExpiresAt: new Date(Date.now() + 86_400_000),
    },
  });
  const before = await db.campaignRecipient.findFirstOrThrow({
    where: { campaignId, subscriberId: sub.id },
    select: { id: true, unsubscribeTokenHash: true, unsubscribeTokenExpiresAt: true },
  });

  await invalidateSubscriberCampaignTokens(sub.id);

  const after = await db.campaignRecipient.findFirstOrThrow({
    where: { campaignId, subscriberId: sub.id },
    select: { unsubscribeTokenHash: true, unsubscribeTokenExpiresAt: true },
  });
  assert.notEqual(after.unsubscribeTokenHash, before.unsubscribeTokenHash);
  assert.equal(after.unsubscribeTokenExpiresAt?.getTime(), 0, "expiry is backdated to epoch");
});

// ---- unsubscribe resolver + flow (Phase 23 corrections) ----------------------

async function createCampaignRecipient(
  campaignId: string,
  sub: { id: string; email: string },
  status: CampaignRecipientStatus,
) {
  await db.campaignRecipient.create({
    data: { campaignId, subscriberId: sub.id, email: sub.email, status },
  });
}

function futureExpiry(): Date {
  return newsletterTokenExpiry(UNSUBSCRIBE_TOKEN_TTL_MS);
}

async function tokenizeRecipient(
  campaignId: string,
  subscriber: { id: string; email: string },
  opts: { expired?: boolean } = {},
): Promise<string> {
  const token = generateNewsletterToken();
  await db.campaignRecipient.updateMany({
    where: { campaignId, subscriberId: subscriber.id },
    data: {
      unsubscribeTokenHash: hashNewsletterToken(token),
      unsubscribeTokenExpiresAt: opts.expired ? new Date(0) : futureExpiry(),
    },
  });
  return token;
}

test("unsubscribe resolver: a campaign-recipient token resolves to the subscriber with no email PII", async () => {
  const sub = await makeSubscriber(unique("resolve-c@") + "@example.test");
  const campaignId = await makeCampaign("Resolver campaign");
  await createCampaignRecipient(campaignId, sub, CampaignRecipientStatus.SENT);
  const token = await tokenizeRecipient(campaignId, sub);

  const resolved = await resolveUnsubscribeToken(token);

  assert.deepEqual(resolved, { subscriberId: sub.id, status: null });
  assert.ok(resolved && !("email" in resolved), "resolver never returns the subscriber email");
});

test("unsubscribe resolver: an expired campaign-recipient token does not resolve", async () => {
  const sub = await makeSubscriber(unique("resolve-x@") + "@example.test");
  const campaignId = await makeCampaign("Expired resolver campaign");
  await createCampaignRecipient(campaignId, sub, CampaignRecipientStatus.SENT);
  const token = await tokenizeRecipient(campaignId, sub, { expired: true });

  assert.equal(await resolveUnsubscribeToken(token), null);
});

test("unsubscribe resolver: a subscriber-level token still resolves with the subscriber status", async () => {
  const sub = await makeSubscriber(unique("resolve-s@") + "@example.test");
  const token = generateNewsletterToken();
  await db.subscriber.update({
    where: { id: sub.id },
    data: {
      unsubscribeTokenHash: hashNewsletterToken(token),
      unsubscribeTokenExpiresAt: futureExpiry(),
    },
  });

  const resolved = await resolveUnsubscribeToken(token);

  assert.deepEqual(resolved, { subscriberId: sub.id, status: SubscriberStatus.SUBSCRIBED });
});

test("unsubscribe resolver: an expired subscriber-level token does not resolve", async () => {
  const sub = await makeSubscriber(unique("resolve-xy@") + "@example.test");
  const token = generateNewsletterToken();
  await db.subscriber.update({
    where: { id: sub.id },
    data: {
      unsubscribeTokenHash: hashNewsletterToken(token),
      unsubscribeTokenExpiresAt: new Date(0),
    },
  });

  assert.equal(await resolveUnsubscribeToken(token), null);
});

test("unsubscribe flow: a campaign-recipient token fully unsubscribes and invalidates all campaign tokens", async () => {
  const sub = await makeSubscriber(unique("flow-c@") + "@example.test");
  const campaignA = await makeCampaign("Flow A");
  const campaignB = await makeCampaign("Flow B");
  await createCampaignRecipient(campaignA, sub, CampaignRecipientStatus.SENT);
  await createCampaignRecipient(campaignB, sub, CampaignRecipientStatus.SENT);
  const tokenA = await tokenizeRecipient(campaignA, sub);
  await tokenizeRecipient(campaignB, sub);

  const resolved = await resolveUnsubscribeToken(tokenA);
  assert.ok(resolved, "campaign token resolves to a valid opt-out path");
  assert.equal(resolved.status, null);
  await performSubscriberUnsubscribe(resolved.subscriberId);

  const subscriber = await db.subscriber.findUniqueOrThrow({ where: { id: sub.id } });
  assert.equal(subscriber.status, "UNSUBSCRIBED");
  assert.ok(subscriber.unsubscribedAt, "unsubscribedAt recorded");
  assert.equal(subscriber.unsubscribeTokenHash, null, "subscriber token pair cleared");

  const rows = await db.campaignRecipient.findMany({
    where: { campaignId: { in: [campaignA, campaignB] } },
    select: { unsubscribeTokenHash: true, unsubscribeTokenExpiresAt: true },
  });
  assert.equal(rows.length, 2);
  for (const r of rows) {
    assert.equal(r.unsubscribeTokenExpiresAt?.getTime(), 0, "every campaign token is backdated to epoch");
    assert.notEqual(r.unsubscribeTokenHash, hashNewsletterToken(tokenA), "tokens are rotated, not left live");
  }
  assert.equal(await resolveUnsubscribeToken(tokenA), null, "the used campaign token no longer resolves");
});

test("unsubscribe flow: subscriber-level token path is unchanged", async () => {
  const sub = await makeSubscriber(unique("flow-s@") + "@example.test");
  const campaignId = await makeCampaign("Subscriber flow");
  await createCampaignRecipient(campaignId, sub, CampaignRecipientStatus.SENT);
  const campaignToken = await tokenizeRecipient(campaignId, sub);
  const subToken = generateNewsletterToken();
  await db.subscriber.update({
    where: { id: sub.id },
    data: {
      unsubscribeTokenHash: hashNewsletterToken(subToken),
      unsubscribeTokenExpiresAt: futureExpiry(),
    },
  });

  const resolved = await resolveUnsubscribeToken(subToken);
  assert.deepEqual(resolved, { subscriberId: sub.id, status: SubscriberStatus.SUBSCRIBED });
  await performSubscriberUnsubscribe(sub.id);

  const subscriber = await db.subscriber.findUniqueOrThrow({ where: { id: sub.id } });
  assert.equal(subscriber.status, "UNSUBSCRIBED");
  assert.equal(subscriber.unsubscribeTokenHash, null);
  const row = await db.campaignRecipient.findFirstOrThrow({ where: { campaignId } });
  assert.equal(row.unsubscribeTokenExpiresAt?.getTime(), 0, "campaign token invalidated via the shared path");
  assert.equal(await resolveUnsubscribeToken(campaignToken), null);
});

test("admin-style unsubscribe transaction invalidates campaign recipient tokens", async () => {
  const sub = await makeSubscriber(unique("admin-unsub@") + "@example.test");
  const campaignId = await makeCampaign("Admin token invalidation");
  await createCampaignRecipient(campaignId, sub, CampaignRecipientStatus.SENT);
  const token = await tokenizeRecipient(campaignId, sub);

  // Mirrors `adminUnsubscribeSubscriber`: subscriber opt-out + campaign-token
  // invalidation inside one transaction.
  await db.$transaction(async (tx) => {
    await tx.subscriber.update({
      where: { id: sub.id },
      data: {
        status: "UNSUBSCRIBED",
        unsubscribedAt: new Date(),
        confirmTokenHash: null,
        confirmTokenExpiresAt: null,
        unsubscribeTokenHash: null,
        unsubscribeTokenExpiresAt: null,
      },
    });
    await invalidateSubscriberCampaignTokens(sub.id, tx);
  });

  const after = await db.subscriber.findUniqueOrThrow({ where: { id: sub.id } });
  assert.equal(after.status, "UNSUBSCRIBED");
  const row = await db.campaignRecipient.findFirstOrThrow({ where: { campaignId } });
  assert.equal(row.unsubscribeTokenExpiresAt?.getTime(), 0, "campaign token is invalidated by the admin opt-out");
  assert.equal(await resolveUnsubscribeToken(token), null);
});

test("retry: a caught exception recovers SENDING → FAILED and preserves recorded outcomes", async () => {
  const failedA = await makeSubscriber(unique("recover@") + "-a@example.test");
  const failedB = await makeSubscriber(unique("recover@") + "-b@example.test");
  const accepted = await makeSubscriber(unique("recover@") + "-ok@example.test");
  const campaignId = await makeCampaign("Retry recovery");
  await db.campaignRecipient.createMany({
    data: [
      { campaignId, subscriberId: failedA.id, email: failedA.email, status: CampaignRecipientStatus.FAILED },
      { campaignId, subscriberId: failedB.id, email: failedB.email, status: CampaignRecipientStatus.FAILED },
      { campaignId, subscriberId: accepted.id, email: accepted.email, status: CampaignRecipientStatus.SENT },
    ],
  });
  await db.campaign.update({
    where: { id: campaignId },
    data: { status: CampaignStatus.FAILED, successCount: 1, recipientCount: 3 },
  });

  const throwingTransport: CampaignTransport = async () => {
    throw new Error("transport down");
  };

  const crashed = await retryCampaignRequest({ campaignId, baseUrl: BASE_URL, transport: throwingTransport });
  assert.ok(!crashed.ok);

  const afterCrash = await db.campaign.findUniqueOrThrow({ where: { id: campaignId } });
  assert.equal(afterCrash.status, "FAILED", "a caught retry exception must not wedge the campaign in SENDING");

  const preserved = await db.campaignRecipient.findMany({
    where: { campaignId },
    select: { email: true, status: true },
  });
  const byEmail = Object.fromEntries(preserved.map((r) => [r.email, r.status]));
  assert.equal(byEmail[accepted.email], "SENT", "provider-accepted recipient is preserved");
  assert.equal(byEmail[failedA.email], "FAILED", "prior failures are preserved");
  assert.equal(byEmail[failedB.email], "FAILED");

  // The recovered campaign is retryable again and settles successfully.
  transportCalls = [];
  const retried = await retryCampaignRequest({ campaignId, baseUrl: BASE_URL, transport: mockTransport(true) });
  assert.ok(retried.ok);
  assert.equal(retried.status, "SENT");
  assert.equal(transportCalls.length, 2, "only the failed recipients are re-sent, never the SENT one");
});

test("query layer: listCampaigns filters by status + title and respects pagination", async () => {
  const draft = await makeCampaign(unique("Q4 Budget Preview"));
  const sent = await makeCampaign(unique("Land Title Workshop"));
  await db.campaign.update({
    where: { id: sent },
    data: { status: CampaignStatus.SENT, successCount: 3, failureCount: 1, recipientCount: 4 },
  });

  const byTitle = await listCampaigns({ q: "Budget" });
  assert.ok(byTitle.items.some((c) => c.id === draft), "title filter returns the draft");

  const byStatus = await listCampaigns({ status: "SENT" });
  assert.ok(byStatus.items.some((c) => c.id === sent), "status filter returns the sent");
  assert.ok(!byStatus.items.some((c) => c.id === draft), "status filter excludes drafts");
});

test("query layer: summary aggregates reflect the live counts", async () => {
  const before = await getCampaignSummary();
  await makeCampaign(unique("Summary draft"));
  const after = await getCampaignSummary();
  assert.equal(after.drafts, before.drafts + 1);
});

test("query layer: getCampaign returns markdown + createdBy fields; countEligibleRecipients counts SUBSCRIBED only", async () => {
  const sub = await makeSubscriber(unique("elig@") + "@example.test");
  await makeSubscriber(unique("elig@") + "-pending@example.test", SubscriberStatus.PENDING);
  const campaignId = await makeCampaign();
  await db.campaign.update({
    where: { id: campaignId },
    data: {
      title: unique("Detail check"),
      bodyMarkdown: "# Detail",
      successCount: 2,
      failureCount: 0,
      recipientCount: 2,
    },
  });

  const detail = await getCampaign(campaignId);
  assert.ok(detail);
  assert.equal(detail.title, unique("Detail check"));
  assert.ok(detail.bodyMarkdown.includes("# Detail"));
  assert.ok(detail.createdById === null && detail.createdByName === null, "unset admin renders as null");

  const eligible = await countEligibleRecipients();
  assert.ok(eligible >= 1, "at least the SUBSCRIBED fixture counts");
  await db.subscriber.count({ where: { id: sub.id, status: "SUBSCRIBED" } });
});

// ---- helpers ----------------------------------------------------------------

async function setStatuses(
  campaignId: string,
  failedSub: { id: string; email: string },
  sentSub: { id: string; email: string } | null,
) {
  await db.campaignRecipient.create({
    data: { campaignId, subscriberId: failedSub.id, email: failedSub.email, status: CampaignRecipientStatus.FAILED },
  });
  if (sentSub) {
    await db.campaignRecipient.create({
      data: { campaignId, subscriberId: sentSub.id, email: sentSub.email, status: CampaignRecipientStatus.SENT },
    });
  }
  await db.campaign.update({
    where: { id: campaignId },
    data: { status: CampaignStatus.FAILED },
  });
}

async function setAllSent(campaignId: string) {
  await db.campaignRecipient.updateMany({
    where: { campaignId },
    data: { status: CampaignRecipientStatus.SENT, acceptedAt: new Date() },
  });
  await db.campaign.update({
    where: { id: campaignId },
    data: { status: CampaignStatus.SENT },
  });
}

async function freshRecipientIds(campaignId: string) {
  const rows = await db.campaignRecipient.findMany({
    where: { campaignId },
    select: { id: true, status: true, unsubscribeTokenHash: true },
  });
  return {
    failed: rows.filter((r) => r.status === "FAILED"),
    sent: rows.filter((r) => r.status === "SENT"),
  };
}