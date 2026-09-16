import en from "../../../messages/en.json" with { type: "json" };
import zh from "../../../messages/zh.json" with { type: "json" };
import fr from "../../../messages/fr.json" with { type: "json" };
import { type Locale } from "@/i18n/routing";

/**
 * Framework-free access to the localized email copy.
 *
 * Pure + synchronous so the email builders in `src/lib/email` stay unit-testable
 * under plain Node (no next-intl request scope). The catalog is the single
 * source of truth: the same keys are enforced across every locale by the
 * Phase 30 parity test.
 */

const catalogs = { en, zh, fr } as const;

export type EmailMessages = (typeof en)["emails"];

export function emailMessages(locale: string | Locale | undefined): EmailMessages {
  if (locale === "zh" || locale === "fr") return catalogs[locale].emails;
  return catalogs.en.emails;
}

/** Simple `{placeholder}` interpolation — enough for the email copy. */
export function formatEmail(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
}