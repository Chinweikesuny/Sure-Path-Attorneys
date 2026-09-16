import type { SiteSettings } from "@/lib/site-settings";
import { HERO_POSITIONS, type HeroPosition } from "@/lib/home/hero-positions";
import {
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

/**
 * Site Settings admin forms (Phase 12).
 *
 * The editor posts the canonical set of site-wide fields back to
 * `updateSettings`, which validates them server-side and upserts the
 * `SiteSetting` singleton. Every field maps to a typed column; address and
 * phone lists are newline-delimited in storage (see `src/lib/site-settings.ts`).
 *
 * `url`/`locale` are not editable here — they come from the environment /
 * static configuration and are shown read-only in the editor.
 */

export type SettingsFormValues = {
  siteName: string;
  tagline: string;
  description: string;
  businessHours: string;
  addressLine1: string;
  addressLine2: string;
  addressLine3: string;
  phones: string[];
  email: string;
  careersEmail: string;
  linkedin: string;
  x: string;
  instagram: string;
  facebook: string;
  legalDisclaimer: string;
  /**
   * Homepage hero cover overrides, keyed by slide position. Each value is the
   * selected Media id, or "" for "use the default image". The server
   * re-validates every non-empty id against the media library before saving.
   */
  heroImages: Record<HeroPosition, string>;
  /**
   * The site logo. A Media id, or "" to keep the bundled /logo.png. The server
   * re-validates a non-empty id against the media library before saving.
   */
  logoMediaId: string;
};

export type SettingsFormState = {
  ok?: boolean;
  /** True when a save persisted changes; false when nothing changed. */
  saved?: boolean;
  error?: string;
  fieldErrors?: Partial<Record<keyof SettingsFormValues, string>>;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_PATTERN = /^\+?[0-9][0-9 ()\-]{5,}$/;
const URL_PATTERN = /^https?:\/\/[^\s]+$/i;
const MEDIA_ID_PATTERN = /^[A-Za-z0-9_-]+$/;

export const ADDRESS_LINE_COUNT = 3;

/** Map the effective public settings into editable form values. */
export function toFormValues(settings: SiteSettings): SettingsFormValues {
  const heroImages = Object.fromEntries(
    HERO_POSITIONS.map((position) => [position, ""]),
  ) as Record<HeroPosition, string>;
  for (const override of settings.heroImageOverrides) {
    heroImages[override.position] = override.mediaId;
  }

  return {
    siteName: settings.name,
    tagline: settings.tagline,
    description: settings.description,
    businessHours: settings.businessHours,
    addressLine1: settings.contact.address.line1,
    addressLine2: settings.contact.address.line2,
    addressLine3: settings.contact.address.line3,
    phones: settings.contact.phones.slice(0, MAX_PHONES),
    email: settings.contact.email,
    careersEmail: settings.contact.careersEmail,
    linkedin: settings.social.linkedin.url,
    x: settings.social.x.url,
    instagram: settings.social.instagram.url,
    facebook: settings.social.facebook.url,
    legalDisclaimer: settings.legalDisclaimer,
    heroImages,
    logoMediaId: settings.logo.mediaId ?? "",
  };
}

function social(value: string): string | null {
  const trimmed = value.trim();
  return trimmed || null;
}

/**
 * Server-authoritative validation. Returns a `SettingsFormState` with field
 * errors (and a leading form-level message) when anything fails, else `null`.
 */
export function validateSettings(values: SettingsFormValues): SettingsFormState | null {
  const fieldErrors: NonNullable<SettingsFormState["fieldErrors"]> = {};

  if (!values.siteName) fieldErrors.siteName = "A firm name is required.";
  else if (values.siteName.length > MAX_SITE_NAME)
    fieldErrors.siteName = `Firm name must be ${MAX_SITE_NAME} characters or fewer.`;

  if (values.tagline.length > MAX_TAGLINE)
    fieldErrors.tagline = `Tagline must be ${MAX_TAGLINE} characters or fewer.`;

  if (!values.description.trim()) fieldErrors.description = "A description is required.";
  else if (values.description.length > MAX_DESCRIPTION)
    fieldErrors.description = `Description must be ${MAX_DESCRIPTION} characters or fewer.`;

  if (!values.businessHours.trim()) fieldErrors.businessHours = "Working hours are required.";
  else if (values.businessHours.length > MAX_BUSINESS_HOURS)
    fieldErrors.businessHours = `Working hours must be ${MAX_BUSINESS_HOURS} characters or fewer.`;

  for (const key of ["addressLine1", "addressLine2", "addressLine3"] as const) {
    if (values[key].length > MAX_ADDRESS_LINE) {
      fieldErrors[key] = `Address lines must be ${MAX_ADDRESS_LINE} characters or fewer.`;
    }
  }

  if (values.phones.length > MAX_PHONES) {
    fieldErrors.phones = `At most ${MAX_PHONES} phone numbers are allowed.`;
  } else if (values.phones.some((phone) => !phone || phone.length > MAX_PHONE || !PHONE_PATTERN.test(phone))) {
    fieldErrors.phones = "Each phone number must be 6–40 characters using digits, spaces, +, ( ) or -.";
  }

  if (!values.email) fieldErrors.email = "A contact email is required.";
  else if (values.email.length > MAX_EMAIL || !EMAIL_PATTERN.test(values.email))
    fieldErrors.email = "Please enter a valid email address.";

  if (!values.careersEmail) fieldErrors.careersEmail = "A careers email is required.";
  else if (values.careersEmail.length > MAX_EMAIL || !EMAIL_PATTERN.test(values.careersEmail))
    fieldErrors.careersEmail = "Please enter a valid email address.";

  for (const key of ["linkedin", "x", "instagram", "facebook"] as const) {
    const value = values[key];
    if (value.length > MAX_SOCIAL_URL) {
      fieldErrors[key] = `URLs must be ${MAX_SOCIAL_URL} characters or fewer.`;
    } else if (value && !URL_PATTERN.test(value)) {
      fieldErrors[key] = "Must be a full http(s):// URL, or leave blank to hide this profile.";
    }
  }

  if (!values.legalDisclaimer.trim()) fieldErrors.legalDisclaimer = "A legal disclaimer is required.";
  else if (values.legalDisclaimer.length > MAX_LEGAL_DISCLAIMER)
    fieldErrors.legalDisclaimer = `Legal disclaimer must be ${MAX_LEGAL_DISCLAIMER.toLocaleString()} characters or fewer.`;

  for (const position of HERO_POSITIONS) {
    const id = values.heroImages[position];
    if (id && (id.length > 64 || !MEDIA_ID_PATTERN.test(id))) {
      fieldErrors.heroImages =
        "A selected cover image is not valid — choose it again from the media library.";
      break;
    }
  }

  if (values.logoMediaId && (values.logoMediaId.length > 80 || !MEDIA_ID_PATTERN.test(values.logoMediaId))) {
    fieldErrors.logoMediaId =
      "The selected logo is not valid — choose it again from the media library.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { error: "Please correct the highlighted fields.", fieldErrors };
  }
  return null;
}

/** Build the site-setting text columns from validated form values. */
export function toStorage(values: SettingsFormValues) {
  return {
    siteName: values.siteName.trim(),
    tagline: values.tagline.trim(),
    description: values.description.trim(),
    businessHours: values.businessHours.trim(),
    contactAddress: [values.addressLine1, values.addressLine2, values.addressLine3]
      .map((line) => line.trim())
      .join("\n"),
    contactPhone: values.phones
      .map((phone) => phone.trim())
      .filter(Boolean)
      .join("\n"),
    contactEmail: values.email.trim(),
    contactCareersEmail: values.careersEmail.trim(),
    socialLinkedin: social(values.linkedin),
    socialX: social(values.x),
    socialInstagram: social(values.instagram),
    socialFacebook: social(values.facebook),
    legalDisclaimer: values.legalDisclaimer.trim(),
  };
}