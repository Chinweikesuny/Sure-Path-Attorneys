"use client";

import { useActionState, useState } from "react";
import { useTranslations } from "next-intl";
import type { ApplicationFormState, ApplicationDraft } from "@/lib/admin/application-form";
import { submitApplication } from "@/lib/admin/applications-actions";
import { Field, TextInput, inputClass } from "@/components/admin/team/fields";

type PublicApplicationFormProps = {
  jobId: string;
  jobTitle: string;
};

function blankDraft(jobId: string): ApplicationDraft {
  return {
    jobId,
    fullName: "",
    email: "",
    phone: null,
    coverLetter: null,
    cv: null,
  };
}

export function PublicApplicationForm({ jobId, jobTitle }: PublicApplicationFormProps) {
  const [state, formAction, pending] = useActionState(submitApplication, {} as ApplicationFormState);
  const [draft, setDraft] = useState<ApplicationDraft>(blankDraft(jobId));
  const t = useTranslations("applicationForm");

  const fieldErrors = state.fieldErrors ?? {};

  if (state.ok) {
    return (
      <div className="border border-emerald-700/30 bg-emerald-50 p-8 text-center">
        <h3 className="font-serif text-xl text-navy-900">{t("successHeading")}</h3>
        <p className="mt-3 text-[0.9375rem] text-ink-soft">
          {t.rich("successBody", {
            jobTitle,
            strong: (chunks) => <strong>{chunks}</strong>,
          })}
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="space-y-5" noValidate>
      <input type="hidden" name="jobId" value={jobId} />

      {state.error && (
        <div
          role="alert"
          className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {state.error}
        </div>
      )}

      <Field label={t("nameLabel")} htmlFor="fullName" error={fieldErrors.fullName}>
        <TextInput
          name="fullName"
          value={draft.fullName}
          onChange={(v) => setDraft((prev) => ({ ...prev, fullName: v }))}
          placeholder={t("namePlaceholder")}
          invalid={!!fieldErrors.fullName}
          autoComplete="name"
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label={t("emailLabel")} htmlFor="email" error={fieldErrors.email}>
          <TextInput
            name="email"
            value={draft.email}
            onChange={(v) => setDraft((prev) => ({ ...prev, email: v }))}
            placeholder={t("emailPlaceholder")}
            invalid={!!fieldErrors.email}
            autoComplete="email"
          />
        </Field>
        <Field label={t("phoneLabel")} htmlFor="phone" error={fieldErrors.phone}>
          <TextInput
            name="phone"
            value={draft.phone ?? ""}
            onChange={(v) => setDraft((prev) => ({ ...prev, phone: v || null }))}
            placeholder={t("phonePlaceholder")}
            invalid={!!fieldErrors.phone}
            autoComplete="tel"
          />
        </Field>
      </div>

      <Field label={t("coverLetterLabel")} htmlFor="coverLetter" error={fieldErrors.coverLetter}>
        <textarea
          id="coverLetter"
          name="coverLetter"
          value={draft.coverLetter ?? ""}
          onChange={(e) => setDraft((prev) => ({ ...prev, coverLetter: e.target.value || null }))}
          rows={6}
          maxLength={5000}
          aria-invalid={!!fieldErrors.coverLetter}
          className={inputClass(!!fieldErrors.coverLetter)}
          placeholder={t("coverLetterPlaceholder")}
        />
      </Field>

      <Field
        label={t("cvLabel")}
        htmlFor="cv"
        error={fieldErrors.cv}
        hint={t("cvHint")}
      >
        <input
          id="cv"
          name="cv"
          type="file"
          accept="application/pdf"
          onChange={(e) =>
            setDraft((prev) => ({ ...prev, cv: e.target.files?.[0] ?? null }))
          }
          aria-invalid={!!fieldErrors.cv}
          className="block w-full text-sm text-ink file:mr-4 file:rounded-[var(--radius-blob)] file:border-0 file:bg-navy-800 file:px-4 file:py-2 file:text-sm file:font-medium file:text-paper hover:file:bg-navy-700"
        />
      </Field>

      <div className="pt-2">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center justify-center rounded-[var(--radius-blob)] bg-navy-800 px-6 py-3 text-sm font-medium text-paper transition-colors hover:bg-navy-900 disabled:opacity-50"
        >
          {pending ? t("submittingButton") : t("submitButton")}
        </button>
      </div>
    </form>
  );
}