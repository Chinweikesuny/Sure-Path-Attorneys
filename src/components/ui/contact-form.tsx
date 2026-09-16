"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { submitEnquiry } from "@/lib/admin/enquiries-actions";
import type { EnquiryFormState } from "@/lib/admin/enquiry-form";

const fieldClasses =
  "w-full rounded-[var(--radius-blob)] border border-line bg-paper px-4 py-3 text-sm text-ink placeholder:text-ink-faint outline-none transition-colors focus-visible:ring-2 focus-visible:ring-gold-500";

/**
 * Public contact/enquiry form. Submits to the `submitEnquiry` server action,
 * which is the authoritative validation + persistence layer. The submission
 * response never claims an email was delivered: enquiries are persisted
 * regardless of whether notification email is configured.
 */
export function ContactForm({ className }: { className?: string }) {
  const t = useTranslations("contactForm");
  const [state, formAction, pending] = useActionState(submitEnquiry, {} as EnquiryFormState);
  const fieldErrors = state.fieldErrors ?? {};

  if (state.ok) {
    return (
      <div
        role="status"
        className={cn(
          "rounded-[var(--radius-blob)] border border-gold-500/40 bg-gold-500/10 p-5 text-[0.9375rem] text-gold-600",
          className,
        )}
      >
        {t("success")}
      </div>
    );
  }

  return (
    <form
      action={formAction}
      noValidate
      aria-busy={pending}
      className={cn("flex flex-col gap-5", className)}
    >
      {state.error && (
        <div
          role="alert"
          className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {state.error}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className="mb-2 block text-small font-medium text-navy-900">
            {t("nameLabel")}
          </label>
          <input
            id="contact-name"
            name="name"
            type="text"
            autoComplete="name"
            required
            maxLength={120}
            placeholder={t("namePlaceholder")}
            aria-invalid={!!fieldErrors.name}
            className={cn(fieldClasses, fieldErrors.name && "border-red-700")}
          />
          {fieldErrors.name ? (
            <p className="mt-1 text-small text-red-600">{fieldErrors.name}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="contact-email" className="mb-2 block text-small font-medium text-navy-900">
            {t("emailLabel")}
          </label>
          <input
            id="contact-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={254}
            placeholder={t("emailPlaceholder")}
            aria-invalid={!!fieldErrors.email}
            className={cn(fieldClasses, fieldErrors.email && "border-red-700")}
          />
          {fieldErrors.email ? (
            <p className="mt-1 text-small text-red-600">{fieldErrors.email}</p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-phone" className="mb-2 block text-small font-medium text-navy-900">
            {t("phoneLabel")}
          </label>
          <input
            id="contact-phone"
            name="phone"
            type="tel"
            autoComplete="tel"
            maxLength={40}
            placeholder={t("phonePlaceholder")}
            aria-invalid={!!fieldErrors.phone}
            className={cn(fieldClasses, fieldErrors.phone && "border-red-700")}
          />
          {fieldErrors.phone ? (
            <p className="mt-1 text-small text-red-600">{fieldErrors.phone}</p>
          ) : null}
        </div>

        <div>
          <label htmlFor="contact-subject" className="mb-2 block text-small font-medium text-navy-900">
            {t("subjectLabel")}
          </label>
          <input
            id="contact-subject"
            name="subject"
            type="text"
            maxLength={200}
            placeholder={t("subjectPlaceholder")}
            aria-invalid={!!fieldErrors.subject}
            className={cn(fieldClasses, fieldErrors.subject && "border-red-700")}
          />
          {fieldErrors.subject ? (
            <p className="mt-1 text-small text-red-600">{fieldErrors.subject}</p>
          ) : null}
        </div>
      </div>

      <div>
        <label htmlFor="contact-message" className="mb-2 block text-small font-medium text-navy-900">
          {t("messageLabel")}
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={6}
          required
          maxLength={5000}
          placeholder={t("messagePlaceholder")}
          aria-invalid={!!fieldErrors.message}
          className={cn(fieldClasses, "resize-y", fieldErrors.message && "border-red-700")}
        />
        {fieldErrors.message ? (
          <p className="mt-1 text-small text-red-600">{fieldErrors.message}</p>
        ) : null}
      </div>

      {fieldErrors.form ? (
        <p className="text-small text-red-600">{fieldErrors.form}</p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-blob)] bg-navy-800 px-6 py-3 text-[0.9375rem] font-medium tracking-wide text-paper transition-colors hover:bg-navy-700 disabled:opacity-60"
      >
        {pending ? t("sendingButton") : t("sendButton")}
      </button>
    </form>
  );
}