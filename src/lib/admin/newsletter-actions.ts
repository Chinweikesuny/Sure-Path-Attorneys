"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { Prisma, SubscriberStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";

/**
 * Admin newsletter mutations + CSV export (Phase 15).
 *
 * Every action re-resolves the administrator and the NEWSLETTER_MANAGE
 * permission server-side (nav gating is not security). Audit events carry only
 * the subscriber id and statuses/counts — never emails or token material.
 *
 * Semantics:
 *   - Admin unsubscribe: a deliberate administrative opt-out. Records
 *     `unsubscribedAt`, clears the token pair, writes SUBSCRIBER_UNSUBSCRIBED.
 *   - Admin reactivate: an ADMINISTRATIVE state change. It must NOT pretend to
 *     be fresh public consent — `consentAt` and `confirmedAt` are preserved,
 *     and any existing tokenized unsubscribe link keeps working.
 *   - Delete: hard delete of the Subscriber row only (affects no other entity).
 */

export type NewsletterAdminState = {
  ok?: boolean;
  error?: string;
};

function nonEmpty(formData: FormData, key: string): string {
  return (formData.get(key)?.toString() ?? "").trim();
}

async function requestContext() {
  const requestHeaders = await headers();
  return describeRequest(requestHeaders);
}

function isMissingRecord(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
}

/** Admin opt-out (NEWSLETTER_MANAGE). Idempotent for already-unsubscribed. */
export async function adminUnsubscribeSubscriber(
  formData: FormData,
): Promise<NewsletterAdminState> {
  const current = await assertPermission("NEWSLETTER_MANAGE");
  if (!current) return { error: "You are not authorised to manage newsletter subscribers." };

  const id = nonEmpty(formData, "id");
  if (!id) return { error: "Missing subscriber id." };

  const existing = await db.subscriber.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!existing) return { error: "This subscriber no longer exists." };

  if (existing.status === "UNSUBSCRIBED") return { ok: true };
  if (existing.status === "PENDING") {
    return { error: "This subscription is still pending confirmation. Delete the subscriber instead to remove it." };
  }

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction(async (tx) => {
      await tx.subscriber.update({
        where: { id },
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

    await logAudit({
      actorId: current.admin.id,
      action: "SUBSCRIBER_UNSUBSCRIBED",
      entityType: "Subscriber",
      entityId: id,
      ipAddress,
      userAgent,
      metadata: { subscriberId: id, via: "admin" },
    });

    revalidatePath("/admin/newsletter");
    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) return { error: "This subscriber no longer exists." };
    return { error: "The subscriber could not be unsubscribed. Please try again." };
  }
}

/** Administrative reactivation (NEWSLETTER_MANAGE). See semantics above. */
export async function adminReactivateSubscriber(
  formData: FormData,
): Promise<NewsletterAdminState> {
  const current = await assertPermission("NEWSLETTER_MANAGE");
  if (!current) return { error: "You are not authorised to manage newsletter subscribers." };

  const id = nonEmpty(formData, "id");
  if (!id) return { error: "Missing subscriber id." };

  const existing = await db.subscriber.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!existing) return { error: "This subscriber no longer exists." };

  if (existing.status === "PENDING") {
    return { error: "This subscription never completed confirmation and cannot be reactivated. Delete it instead." };
  }
  if (existing.status === "SUBSCRIBED") return { ok: true };

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction(async (tx) => {
      // Administrative state flip: consent is NOT rewritten (that would fake a
      // fresh public opt-in) and an existing unsubscribe link remains usable.
      await tx.subscriber.update({
        where: { id },
        data: {
          status: "SUBSCRIBED",
          unsubscribedAt: null,
        },
        select: { id: true },
      });
    });

    await logAudit({
      actorId: current.admin.id,
      action: "SUBSCRIBER_REACTIVATED",
      entityType: "Subscriber",
      entityId: id,
      ipAddress,
      userAgent,
      metadata: { subscriberId: id, via: "admin" },
    });

    revalidatePath("/admin/newsletter");
    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) return { error: "This subscriber no longer exists." };
    return { error: "The subscriber could not be reactivated. Please try again." };
  }
}

/** Hard delete of a subscriber row only (NEWSLETTER_MANAGE). Deliberate. */
export async function deleteNewsletterSubscriber(
  formData: FormData,
): Promise<NewsletterAdminState> {
  const current = await assertPermission("NEWSLETTER_MANAGE");
  if (!current) return { error: "You are not authorised to manage newsletter subscribers." };

  const id = nonEmpty(formData, "id");
  if (!id) return { error: "Missing subscriber id." };

  const existing = await db.subscriber.findUnique({
    where: { id },
    select: { id: true, status: true },
  });
  if (!existing) return { error: "This subscriber no longer exists." };

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.$transaction(async (tx) => {
      await tx.subscriber.delete({ where: { id }, select: { id: true } });
    });

    await logAudit({
      actorId: current.admin.id,
      action: "SUBSCRIBER_DELETED",
      entityType: "Subscriber",
      entityId: id,
      ipAddress,
      userAgent,
      metadata: { subscriberId: id },
    });

    revalidatePath("/admin/newsletter");
    return { ok: true };
  } catch (error) {
    if (isMissingRecord(error)) return { error: "This subscriber no longer exists." };
    return { error: "The subscriber could not be deleted." };
  }
}

/** Escape a CSV field and neutralise spreadsheet formula injection (= + - @). */
function escapeCsvValue(value: string): string {
  let safe = value;
  if (/^[=+\-@]/.test(safe)) safe = `'${safe}`;
  return `"${safe.replace(/"/g, '""')}"`;
}

function iso(value: Date | null | undefined): string {
  return value ? value.toISOString() : "";
}

function utcDateStamp(): string {
  return new Date().toISOString().slice(0, 10).replace(/-/g, "");
}

export type NewsletterExportState =
  | { ok: true; csv: string; filename: string }
  | { ok: false; error: string };

/**
 * Server-side CSV export (NEWSLETTER_MANAGE). Default scope excludes
 * UNSUBSCRIBED records unless the explicit "all" scope is selected. Never
 * includes token hashes/expiries or any internal column.
 */
export async function exportNewsletterSubscribers(
  formData: FormData,
): Promise<NewsletterExportState> {
  const current = await assertPermission("NEWSLETTER_MANAGE");
  if (!current) return { ok: false, error: "You are not authorised to export newsletter subscribers." };

  const scope = nonEmpty(formData, "scope") === "all" ? "all" : "active";

  const where =
    scope === "all"
      ? {}
      : { status: { not: "UNSUBSCRIBED" as SubscriberStatus } };

  const rows = await db.subscriber.findMany({
    where,
    orderBy: [{ createdAt: "desc" }],
    select: {
      email: true,
      status: true,
      source: true,
      confirmedAt: true,
      createdAt: true,
      unsubscribedAt: true,
    },
  });

  const statuses = [...new Set(rows.map((row) => row.status))].sort();

  const header = ["email", "status", "source", "confirmedAt", "createdAt", "unsubscribedAt"];
  const csvLines = [
    header.map(escapeCsvValue).join(","),
    ...rows.map((row) =>
      [
        row.email,
        row.status,
        row.source ?? "",
        iso(row.confirmedAt),
        iso(row.createdAt),
        iso(row.unsubscribedAt),
      ]
        .map(escapeCsvValue)
        .join(","),
    ),
  ];

  const { ipAddress, userAgent } = await requestContext();
  await logAudit({
    actorId: current.admin.id,
    action: "NEWSLETTER_EXPORTED",
    entityType: "Subscriber",
    entityId: null,
    ipAddress,
    userAgent,
    metadata: { count: rows.length, statuses, scope },
  });

  console.info("[newsletter] CSV export generated", {
    adminId: current.admin.id,
    count: rows.length,
    statuses,
    scope,
  });

  return {
    ok: true,
    csv: csvLines.join("\n"),
    filename: `newsletter-subscribers-${utcDateStamp()}.csv`,
  };
}