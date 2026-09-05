"use server";

import { headers } from "next/headers";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { siteConfig } from "@/lib/site";
import type { SettingsFormState, SettingsFormValues } from "@/lib/admin/settings-form";
import { toStorage, validateSettings } from "@/lib/admin/settings-form";

/**
 * Site Settings mutations (Phase 12).
 *
 * The only action is a full-settings save. Permission is re-validated
 * server-side on every call (SITE_SETTINGS_EDIT — SUPER_ADMIN only), the form
 * is validated, and the singleton row is upserted. A per-field diff is written
 * to the audit log (SITE_SETTINGS_UPDATED / SiteSetting); writes that change
 * nothing skip both the write and the audit event.
 */

const AUDIT_VALUE_MAX = 200;

function get(formData: FormData, key: string): string {
  return formData.get(key)?.toString() ?? "";
}

function parseValues(formData: FormData): SettingsFormValues {
  const phones = (formData.getAll("phones") ?? [])
    .map((value) => value.toString().trim())
    .filter(Boolean);
  return {
    siteName: get(formData, "siteName"),
    tagline: get(formData, "tagline"),
    description: get(formData, "description"),
    businessHours: get(formData, "businessHours"),
    addressLine1: get(formData, "addressLine1"),
    addressLine2: get(formData, "addressLine2"),
    addressLine3: get(formData, "addressLine3"),
    phones,
    email: get(formData, "email"),
    careersEmail: get(formData, "careersEmail"),
    linkedin: get(formData, "linkedin"),
    x: get(formData, "x"),
    instagram: get(formData, "instagram"),
    facebook: get(formData, "facebook"),
    legalDisclaimer: get(formData, "legalDisclaimer"),
  };
}

function truncate(value: string, max = AUDIT_VALUE_MAX): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}…`;
}

/** Fields in save order; maps to both storage keys and audit labels. */
const FIELD_ORDER = [
  "siteName",
  "tagline",
  "description",
  "businessHours",
  "contactAddress",
  "contactPhone",
  "contactEmail",
  "contactCareersEmail",
  "socialLinkedin",
  "socialX",
  "socialInstagram",
  "socialFacebook",
  "legalDisclaimer",
] as const;

type StorageShape = ReturnType<typeof toStorage>;

function diffChanges(
  current: StorageShape | null,
  next: StorageShape,
): { fields: string[]; changes: { field: string; from: string; to: string }[] } {
  const changes: { field: string; from: string; to: string }[] = [];
  for (const key of FIELD_ORDER) {
    const before = current ? (current[key] ?? "") : "";
    const after = next[key] ?? "";
    if (before !== after) {
      changes.push({ field: key, from: truncate(before), to: truncate(after) });
    }
  }
  return { fields: changes.map((change) => change.field), changes };
}

/** Save the site-wide settings singleton (SITE_SETTINGS_EDIT). */
export async function updateSettings(
  _prev: SettingsFormState,
  formData: FormData,
): Promise<SettingsFormState> {
  const admin = await assertPermission("SITE_SETTINGS_EDIT");
  if (!admin) return { error: "You are not authorised to edit site settings." };

  const values = parseValues(formData);
  const validation = validateSettings(values);
  if (validation) return validation;

  const storage = toStorage(values);

  const current = await db.siteSetting.findUnique({
    where: { id: "singleton" },
  });

  const { fields, changes } = diffChanges(current, storage);
  if (changes.length === 0) {
    return { ok: true, saved: false };
  }

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.siteSetting.upsert({
      where: { id: "singleton" },
      update: { ...storage },
      create: {
        id: "singleton",
        url: siteConfig.url,
        locale: siteConfig.locale,
        ...storage,
      },
    });

    await logAudit({
      actorId: admin.admin.id,
      action: "SITE_SETTINGS_UPDATED",
      entityType: "SiteSetting",
      entityId: "singleton",
      ipAddress,
      userAgent,
      metadata: { fields, changes },
    });

    return { ok: true, saved: true };
  } catch (error) {
    console.error("[settings] failed to save site settings", error);
    return { error: "The settings could not be saved. Please try again." };
  }
}

async function requestContext() {
  const requestHeaders = await headers();
  return describeRequest(requestHeaders);
}