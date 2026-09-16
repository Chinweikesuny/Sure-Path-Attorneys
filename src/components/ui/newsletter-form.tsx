"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import {
  subscribeToNewsletter,
  type NewsletterFormState,
} from "@/lib/newsletter/subscribe";

const initialState: NewsletterFormState = {};

/**
 * Public newsletter subscription form (footer — the primary surface).
 *
 * Wired to the double opt-in Server Action: submissions are validated,
 * rate-limited and deduplicated server-side; a confirmation email (sent to the
 * address) completes the subscription. `onDark` adapts the palette for the
 * navy footer; `className` is forwarded for layout spacing.
 */
export function NewsletterForm({
  onDark = false,
  className,
}: {
  onDark?: boolean;
  className?: string;
}) {
  const t = useTranslations("footer");
  const [state, formAction, pending] = useActionState(subscribeToNewsletter, initialState);

  if (state?.ok) {
    return (
      <div className={className}>
        <p className={cn("text-small", onDark ? "text-gold-300" : "text-gold-600")}>
          {state.message}
        </p>
      </div>
    );
  }

  const emailError = state?.fieldErrors?.email;
  const globalError = state?.error;

  return (
    <form action={formAction} className={cn("flex flex-col gap-3 sm:flex-row", className)} noValidate>
      <div className="flex-1">
        <label htmlFor="newsletter-email" className="sr-only">
          {t("emailLabel")}
        </label>
        <input
          id="newsletter-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder={t("emailPlaceholder")}
          aria-invalid={emailError ? true : undefined}
          aria-describedby={emailError ? "newsletter-email-error" : undefined}
          className={cn(
            "w-full rounded-[var(--radius-blob)] border px-4 py-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-gold-500",
            onDark
              ? "border-[var(--color-line-on-dark)] bg-navy-800 text-paper placeholder:text-paper/40"
              : "border-line bg-paper text-ink placeholder:text-ink-faint",
          )}
        />
        {emailError ? (
          <p
            id="newsletter-email-error"
            role="alert"
            className={cn("mt-2 text-small", onDark ? "text-red-400" : "text-red-600")}
          >
            {emailError}
          </p>
        ) : null}
      </div>
      <button
        type="submit"
        disabled={pending}
        className={cn(
          "rounded-[var(--radius-blob)] px-6 py-3 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60",
          onDark
            ? "bg-gold-500 text-paper hover:bg-gold-600"
            : "bg-navy-800 text-paper hover:bg-navy-700",
        )}
      >
        {pending ? t("subscribing") : t("subscribe")}
      </button>
      {globalError && !emailError ? (
        <p
          role="alert"
          className={cn("text-small", onDark ? "text-red-400" : "text-red-600")}
        >
          {globalError}
        </p>
      ) : null}
    </form>
  );
}