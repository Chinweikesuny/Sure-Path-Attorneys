"use client";

import { useActionState } from "react";
import { requestPremiumPdfDownload } from "@/lib/reports/download";
import { inputClass } from "@/components/admin/team/fields";

/**
 * Public lead-capture form for a premium (gated) report PDF.
 *
 * Submits ONLY the report slug plus the minimal lead fields (name, email,
 * organisation-optional). On success the server returns a short-lived signed
 * download URL; the underlying private object key/URL is never exposed to the
 * browser (local storage backend serves it from /api/storage/public with a
 * 5-minute signature; real object storage uses its presigned URL machinery).
 */
export function ReportDownloadForm({ slug }: { slug: string }) {
  const [state, formAction, pending] = useActionState(requestPremiumPdfDownload, {});

  if (state.ok && state.downloadUrl) {
    return (
      <div className="mt-5">
        <p className="text-[0.9375rem] text-ink-soft">
          Your download is ready. This link expires shortly.
        </p>
        <a
          href={state.downloadUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-2 rounded-[var(--radius-blob)] border border-gold-600 bg-gold-600 px-5 py-2.5 text-sm font-medium text-navy-900 transition-colors hover:bg-gold-500"
        >
          Download premium PDF
        </a>
      </div>
    );
  }

  return (
    <form action={formAction} className="mt-5 space-y-4" noValidate>
      <input type="hidden" name="slug" value={slug} />
      <p className="text-[0.9375rem] text-ink-soft">
        Complete the short form below to download this premium edition.
      </p>

      {state.error && (
        <p role="alert" className="text-sm text-red-700">
          {state.error}
        </p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`lead-name-${slug}`}
            className="mb-1.5 block text-xs font-medium uppercase tracking-[var(--tracking-overline)] text-ink-soft"
          >
            Name
          </label>
          <input
            id={`lead-name-${slug}`}
            name="name"
            type="text"
            autoComplete="name"
            aria-invalid={!!state.fieldErrors?.name}
            className={inputClass(!!state.fieldErrors?.name)}
          />
          {state.fieldErrors?.name && (
            <p id={`lead-name-${slug}-error`} role="alert" className="mt-1.5 text-xs text-red-700">
              {state.fieldErrors.name}
            </p>
          )}
        </div>
        <div>
          <label
            htmlFor={`lead-email-${slug}`}
            className="mb-1.5 block text-xs font-medium uppercase tracking-[var(--tracking-overline)] text-ink-soft"
          >
            Work email
          </label>
          <input
            id={`lead-email-${slug}`}
            name="email"
            type="email"
            autoComplete="email"
            aria-invalid={!!state.fieldErrors?.email}
            className={inputClass(!!state.fieldErrors?.email)}
          />
          {state.fieldErrors?.email && (
            <p id={`lead-email-${slug}-error`} role="alert" className="mt-1.5 text-xs text-red-700">
              {state.fieldErrors.email}
            </p>
          )}
        </div>
      </div>

      <div>
        <label
          htmlFor={`lead-organisation-${slug}`}
          className="mb-1.5 block text-xs font-medium uppercase tracking-[var(--tracking-overline)] text-ink-soft"
        >
          Organisation <span className="normal-case text-ink-faint">(optional)</span>
        </label>
        <input
          id={`lead-organisation-${slug}`}
          name="organisation"
          type="text"
          autoComplete="organization"
          aria-invalid={!!state.fieldErrors?.organisation}
          className={inputClass(!!state.fieldErrors?.organisation)}
        />
        {state.fieldErrors?.organisation && (
          <p id={`lead-organisation-${slug}-error`} role="alert" className="mt-1.5 text-xs text-red-700">
            {state.fieldErrors.organisation}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex items-center gap-2 rounded-[var(--radius-blob)] border border-gold-600 bg-gold-600 px-5 py-2.5 text-sm font-medium text-navy-900 transition-colors hover:bg-gold-500 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {pending ? "Preparing download…" : "Download premium PDF"}
      </button>
    </form>
  );
}