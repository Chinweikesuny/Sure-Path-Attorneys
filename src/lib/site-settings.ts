import "server-only";
import { cache } from "react";
import { db } from "@/lib/db";
import { MediaVisibility } from "@prisma/client";
import { siteConfig } from "@/lib/site";
import {
  LOGO_DEFAULT_SRC,
  MAX_ADDRESS_LINE,
  MAX_BUSINESS_HOURS,
  MAX_DESCRIPTION,
  MAX_EMAIL,
  MAX_LEGAL_DISCLAIMER,
  MAX_PHONE,
  MAX_PHONES,
  MAX_SITE_NAME,
  MAX_SOCIAL_URL,
  MAX_TAGLINE,
} from "@/lib/site-settings-constants";
import { parseHeroOverrides, type HeroOverride } from "@/lib/home/hero-overrides";

/**
 * Site settings loader (Phase 12).
 *
 * The `SiteSetting` singleton is the canonical runtime source for global site
 * content. Each known field has a typed column; values are merged DB-first —
 * a stored value is used only when it passes a light validation, otherwise the
 * static `siteConfig` defaults in `src/lib/site.ts` win. The loader never
 * throws: if the row is missing or the database is unreachable it degrades to
 * the static defaults so the public site can never be taken down by a settings
 * read failure.
 *
 * Address lines and phone numbers are stored newline-delimited in the
 * database; `serializeAddress` / `serializePhones` produce that shape for the
 * admin layer and `parseAddress` / `parsePhones` reconstruct them for public
 * consumption. A missing middle line still resolves against the static
 * defaults so rendering code can always rely on three lines.
 */

export type SiteSettings = {
  name: string;
  legalName: string;
  tagline: string;
  description: string;
  businessHours: string;
  contact: {
    address: { line1: string; line2: string; line3: string };
    phones: string[];
    email: string;
    careersEmail: string;
  };
  social: {
    linkedin: { url: string; confirmed: boolean };
    x: { url: string; confirmed: boolean };
    instagram: { url: string; confirmed: boolean };
    facebook: { url: string; confirmed: boolean };
  };
  legalDisclaimer: string;
  /**
   * The effective site logo: the media-library override when one is set and
   * still usable, otherwise the bundled `/logo.png`. `src` is ready to render
   * (`next/image` or a plain `img`); `alt` pairs with it.
   */
  logo: { mediaId: string | null; src: string; alt: string };
  /** Per-position homepage hero cover overrides (empty when none are set). */
  heroImageOverrides: HeroOverride[];
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9][0-9 ()\-]{5,}$/;
const URL_PATTERN = /^https?:\/\/\S+$/i;

type SiteSettingRow = NonNullable<Awaited<ReturnType<typeof db.siteSetting.findUnique>>>;

function pickString(value: string | null | undefined, fallback: string, max: number): string {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.length > max) return fallback;
  return trimmed;
}

function pickEmail(value: string | null | undefined, fallback: string): string {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.length > MAX_EMAIL || !EMAIL_PATTERN.test(trimmed)) return fallback;
  return trimmed;
}

function pickSocial(value: string | null | undefined): { url: string; confirmed: boolean } {
  const trimmed = value?.trim();
  if (!trimmed || trimmed.length > MAX_SOCIAL_URL || !URL_PATTERN.test(trimmed)) {
    return { url: "", confirmed: false };
  }
  return { url: trimmed, confirmed: true };
}

/** Serialize the 3-line public address into the newline-delimited DB format. */
export function serializeAddress(address: { line1: string; line2: string; line3: string }): string {
  return [address.line1, address.line2, address.line3].map((line) => line.trim()).join("\n");
}

/** Serialize a phone list into the newline-delimited DB format. */
export function serializePhones(phones: string[]): string {
  return phones
    .map((phone) => phone.trim())
    .filter(Boolean)
    .join("\n");
}

function parseAddress(value: string | null | undefined): { line1: string; line2: string; line3: string } {
  const lines = (value ?? "")
    .split("\n")
    .map((line) => line.trim());
  return {
    line1:
      (lines[0] && lines[0].length <= MAX_ADDRESS_LINE && lines[0]) || siteConfig.contact.address.line1,
    line2:
      (lines[1] && lines[1].length <= MAX_ADDRESS_LINE && lines[1]) || siteConfig.contact.address.line2,
    line3:
      (lines[2] && lines[2].length <= MAX_ADDRESS_LINE && lines[2]) || siteConfig.contact.address.line3,
  };
}

function parsePhones(value: string | null | undefined): string[] {
  const phones = (value ?? "")
    .split("\n")
    .map((phone) => phone.trim())
    .filter(
      (phone) => phone.length > 0 && phone.length <= MAX_PHONE && PHONE_PATTERN.test(phone),
    )
    .slice(0, MAX_PHONES);
  return phones.length > 0 ? phones : [...siteConfig.contact.phones];
}

function mergeRow(row: SiteSettingRow | null): SiteSettings {
  const name = pickString(row?.siteName ?? null, siteConfig.name, MAX_SITE_NAME);
  return {
    name,
    legalName: name,
    tagline: pickString(row?.tagline ?? null, siteConfig.tagline, MAX_TAGLINE),
    description: pickString(row?.description ?? null, siteConfig.description, MAX_DESCRIPTION),
    businessHours: pickString(
      row?.businessHours ?? null,
      siteConfig.businessHours,
      MAX_BUSINESS_HOURS,
    ),
    contact: {
      address: parseAddress(row?.contactAddress ?? null),
      phones: parsePhones(row?.contactPhone ?? null),
      email: pickEmail(row?.contactEmail ?? null, siteConfig.contact.email),
      careersEmail: pickEmail(
        row?.contactCareersEmail ?? null,
        siteConfig.contact.careersEmail,
      ),
    },
    social: {
      linkedin: pickSocial(row?.socialLinkedin ?? null),
      x: pickSocial(row?.socialX ?? null),
      instagram: pickSocial(row?.socialInstagram ?? null),
      facebook: pickSocial(row?.socialFacebook ?? null),
    },
    legalDisclaimer: pickString(
      row?.legalDisclaimer ?? null,
      siteConfig.legalDisclaimer,
      MAX_LEGAL_DISCLAIMER,
    ),
    logo: {
      mediaId: row?.logoMediaId?.trim() ? row.logoMediaId.slice(0, 80) : null,
      src: LOGO_DEFAULT_SRC,
      alt: name,
    },
    heroImageOverrides: parseHeroOverrides(row?.landingPageHeroOverrides ?? null),
  };
}

/** Single-source default for the canonical public site name. */
export async function getSiteName(): Promise<string> {
  return (await getSiteSettings()).name;
}

/**
 * The effective site settings for the current request. Network-bound at most
 * once per request via React `cache()`. Never throws — falls back to the
 * static `siteConfig` on any read failure.
 */
export const getSiteSettings = cache(async (): Promise<SiteSettings> => {
  let row: SiteSettingRow | null = null;
  try {
    row = await db.siteSetting.findUnique({ where: { id: "singleton" } });
  } catch (error) {
    console.error("[site-settings] failed to load settings; using static defaults", error);
  }

  const settings = mergeRow(row);

  // Resolve the custom logo against the media library. Defensive: a media row
  // that is missing, private or no longer an image silently falls back to the
  // bundled default rather than ever breaking the brand across the site.
  const mediaId = settings.logo.mediaId;
  if (mediaId) {
    try {
      const media = await db.media.findUnique({
        where: { id: mediaId },
        select: { url: true, alt: true, mimeType: true, visibility: true },
      });
      const usable =
        media &&
        media.visibility === MediaVisibility.PUBLIC &&
        media.mimeType?.toLowerCase().startsWith("image/") &&
        typeof media.url === "string" &&
        media.url.trim().length > 0;
      if (usable && media) {
        settings.logo = {
          ...settings.logo,
          src: media.url,
          alt: media.alt?.trim() || settings.logo.alt,
        };
      } else {
        settings.logo = { ...settings.logo, mediaId: null };
      }
    } catch (error) {
      console.error("[site-settings] failed to resolve site logo; using default", error);
    }
  }

  return settings;
});