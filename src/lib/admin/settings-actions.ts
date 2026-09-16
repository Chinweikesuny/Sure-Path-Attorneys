"use server";

import { headers } from "next/headers";
import { db } from "@/lib/db";
import { assertPermission } from "@/lib/auth/session";
import { describeRequest, logAudit } from "@/lib/auth/audit";
import { siteConfig } from "@/lib/site";
import type { SettingsFormState, SettingsFormValues } from "@/lib/admin/settings-form";
import { toStorage, validateSettings } from "@/lib/admin/settings-form";
import { resolvePlacementMedia } from "@/lib/admin/media-selection";
import { HERO_POSITIONS, type HeroPosition } from "@/lib/home/hero-positions";
import {
  parseHeroOverrides,
  sameHeroOverrides,
  type HeroOverride,
} from "@/lib/home/hero-overrides";

/**
 * Site Settings mutations (Phase 12).
 *
 * The only action is a full-settings save. Permission is re-validated
 * server-side on every call (SITE_SETTINGS_EDIT — SUPER_ADMIN only), the form
 * is validated, and the singleton row is upserted. A per-field diff is written
 * to the audit log (SITE_SETTINGS_UPDATED / SiteSetting); writes that change
 * nothing skip both the write and the audit event.
 *
 * Homepage hero cover overrides (Phase 29) are part of the same silent save:
 * each non-empty selection is re-validated against the media library (public
 * image, `hero-image` placement), changes get a fresh `changedAt`, and the
 * resulting array is stored in the `landingPageHeroOverrides` JSON column.
 */

const AUDIT_VALUE_MAX = 200;

function get(formData: FormData, key: string): string {
  return formData.get(key)?.toString() ?? "";
}

function parseValues(formData: FormData): SettingsFormValues {
  const phones = (formData.getAll("phones") ?? [])
    .map((value) => value.toString().trim())
    .filter(Boolean);
  const heroImages = Object.fromEntries(
    HERO_POSITIONS.map((position) => [position, get(formData, `heroImage-${position}`).trim()]),
  ) as Record<HeroPosition, string>;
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
    heroImages,
    logoMediaId: get(formData, "logoMediaId").trim(),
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

type HeroChange = { position: HeroPosition; from: string | null; to: string | null };

/**
 * Merge the editor's desired selections into the stored overrides. Positions
 * left blank drop any stored override; positions re-picked with the same media
 * keep their original `changedAt`; genuinely new/changed picks get the write's
 * timestamp so "Last changed" reflects the actual content mutation.
 */
function nextHeroOverrides(
  current: HeroOverride[],
  desired: Record<HeroPosition, string>,
  changedAt: string,
): HeroOverride[] {
  const currentByPosition = new Map(current.map((override) => [override.position, override]));
  const next: HeroOverride[] = [];
  for (const position of HERO_POSITIONS) {
    const mediaId = desired[position].trim();
    if (!mediaId) continue;
    const existing = currentByPosition.get(position);
    if (existing && existing.mediaId === mediaId) {
      next.push(existing);
    } else {
      next.push({ position, mediaId, changedAt });
    }
  }
  return next;
}

function buildHeroChanges(current: HeroOverride[], next: HeroOverride[]): HeroChange[] {
  const currentByPosition = new Map(current.map((override) => [override.position, override.mediaId]));
  const nextByPosition = new Map(next.map((override) => [override.position, override.mediaId]));
  const changes: HeroChange[] = [];
  for (const position of HERO_POSITIONS) {
    const from = currentByPosition.get(position) ?? null;
    const to = nextByPosition.get(position) ?? null;
    if (from !== to) changes.push({ position, from, to });
  }
  return changes;
}

function heroMediaLabel(id: string | null, labels: Map<string, string>): string {
  if (!id) return "Default image";
  return truncate(labels.get(id) ?? `Media ${id}`, 60);
}

async function loadHeroMediaLabels(ids: string[]): Promise<Map<string, string>> {
  const uniqueIds = [...new Set(ids)].filter((id): id is string => Boolean(id));
  if (uniqueIds.length === 0) return new Map();
  const rows = await db.media.findMany({
    where: { id: { in: uniqueIds } },
    select: { id: true, title: true, alt: true },
  });
  return new Map(rows.map((row) => [row.id, row.title ?? row.alt ?? row.id]));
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

  // Re-validate every hero selection against the media library (public image).
  for (const position of HERO_POSITIONS) {
    const mediaId = values.heroImages[position];
    if (!mediaId) continue;
    const resolution = await resolvePlacementMedia("hero-image", mediaId);
    if (!resolution.ok) {
      return { error: "Please correct the highlighted fields.", fieldErrors: { heroImages: resolution.error } };
    }
  }

  // Re-validate the logo selection against the media library (public image).
  const logoMediaId = values.logoMediaId.trim() || null;
  if (logoMediaId) {
    const resolution = await resolvePlacementMedia("site-logo", logoMediaId);
    if (!resolution.ok) {
      return { error: "Please correct the highlighted fields.", fieldErrors: { logoMediaId: resolution.error } };
    }
  }

  const storage = toStorage(values);

  const current = await db.siteSetting.findUnique({
    where: { id: "singleton" },
  });

  const currentOverrides = parseHeroOverrides(current?.landingPageHeroOverrides ?? null);
  const nextOverrides = nextHeroOverrides(currentOverrides, values.heroImages, new Date().toISOString());
  const overridesChanged = !sameHeroOverrides(currentOverrides, nextOverrides);

  const currentLogoMediaId = current?.logoMediaId ?? null;
  const logoChanged = currentLogoMediaId !== logoMediaId;

  const { fields, changes } = diffChanges(current, storage);
  if (changes.length === 0 && !overridesChanged && !logoChanged) {
    return { ok: true, saved: false };
  }

  const heroChanges = buildHeroChanges(currentOverrides, nextOverrides);
  const involvedIds = heroChanges.flatMap((change) => [change.from, change.to]).filter((id): id is string => Boolean(id));
  const labels = await loadHeroMediaLabels(involvedIds);
  const heroImageChanges = heroChanges.map((change) => ({
    position: change.position,
    from: heroMediaLabel(change.from, labels),
    to: heroMediaLabel(change.to, labels),
  }));

  const logoLabelIds = [currentLogoMediaId, logoMediaId].filter((id): id is string => Boolean(id));
  const logoLabels = await loadHeroMediaLabels(logoLabelIds);
  const logoChange = logoChanged
    ? { field: "siteLogo", from: heroMediaLabel(currentLogoMediaId, logoLabels), to: heroMediaLabel(logoMediaId, logoLabels) }
    : null;

  const { ipAddress, userAgent } = await requestContext();

  try {
    await db.siteSetting.upsert({
      where: { id: "singleton" },
      update: {
        ...storage,
        ...(logoChanged ? { logoMediaId } : {}),
        ...(overridesChanged ? { landingPageHeroOverrides: nextOverrides } : {}),
      },
      create: {
        id: "singleton",
        url: siteConfig.url,
        locale: siteConfig.locale,
        ...storage,
        logoMediaId,
        landingPageHeroOverrides: nextOverrides,
      },
    });

    const auditFields = [
      ...fields,
      ...(logoChanged ? ["siteLogo"] : []),
      ...(overridesChanged ? ["landingPageHeroOverrides"] : []),
    ];

    await logAudit({
      actorId: admin.admin.id,
      action: "SITE_SETTINGS_UPDATED",
      entityType: "SiteSetting",
      entityId: "singleton",
      ipAddress,
      userAgent,
      metadata: {
        fields: auditFields,
        changes,
        ...(heroImageChanges.length > 0 ? { heroImageChanges } : {}),
        ...(logoChange ? { logoChange } : {}),
      },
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