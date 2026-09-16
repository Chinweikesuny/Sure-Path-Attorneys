"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import {
  unsubscribeNewsletter,
  type NewsletterFormState,
} from "@/lib/newsletter/subscribe";

const initialState: NewsletterFormState = {};

/**
 * Self-service unsubscribe button. The page route only validated the token
 * row read-only on GET; the opt-out itself happens EXCLUSIVELY inside this
 * Server Action (POST), never as a side effect of the page render — so email
 * clients and prefetchers can load the link without mutating anything.
 */
export function UnsubscribeNewsletterForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(unsubscribeNewsletter, initialState);
  const t = useTranslations("newsletter.unsubscribeForm");

  if (state?.ok) {
    return (
      <div className="rounded-[var(--radius-blob)] border border-line bg-sand p-6">
        <p className="font-serif text-xl text-navy-900">{t("successHeading")}</p>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{state.message}</p>
      </div>
    );
  }

  return (
    <form action={formAction}>
      <input type="hidden" name="token" value={token} />
      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center rounded-[var(--radius-blob)] bg-navy-800 px-6 py-3 text-sm font-medium text-paper transition-colors hover:bg-navy-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? t("unsubscribingButton") : t("unsubscribeButton")}
      </button>
      {state?.error ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}