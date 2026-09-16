/**
 * Site settings field constraints (Phase 12).
 *
 * Client-safe constants shared by the public settings loader and the admin
 * editor/validation. Kept free of any server-only or database import so the
 * admin editor can bundle them into the browser.
 */

export const MAX_SITE_NAME = 200;
export const MAX_TAGLINE = 120;
export const MAX_DESCRIPTION = 500;
export const MAX_BUSINESS_HOURS = 120;
export const MAX_LEGAL_DISCLAIMER = 2000;
export const MAX_ADDRESS_LINE = 200;
export const MAX_PHONE = 40;
export const MAX_PHONES = 5;
export const MAX_EMAIL = 120;
export const MAX_SOCIAL_URL = 300;
export const LOGO_DEFAULT_SRC = "/logo.png";