"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { SettingsFormState, SettingsFormValues } from "@/lib/admin/settings-form";
import { ADDRESS_LINE_COUNT } from "@/lib/admin/settings-form";
import { updateSettings } from "@/lib/admin/settings-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { Field, TextInput, ReversibleList, inputClass } from "@/components/admin/team/fields";
import type { MediaPickerItem } from "@/lib/admin/media-picker";
import {
  CoverImagesSection,
  type CoverSlot,
} from "@/components/admin/settings/cover-images-section";
import { SiteLogoSection } from "@/components/admin/settings/site-logo-section";

const ADDRESS_LINE_KEYS = ["addressLine1", "addressLine2", "addressLine3"] as const;

const SOCIAL_FIELDS: { key: "linkedin" | "x" | "instagram" | "facebook"; label: string }[] = [
  { key: "linkedin", label: "LinkedIn" },
  { key: "x", label: "X" },
  { key: "instagram", label: "Instagram" },
  { key: "facebook", label: "Facebook" },
];

type SettingsEditorProps = {
  initial: SettingsFormValues;
  canEdit: boolean;
  url: string;
  locale: string;
  heroSlots: CoverSlot[];
  /** The saved site logo (if any), resolved for preview in the logo editor. */
  logoItem: MediaPickerItem | null;
  allowUpload: boolean;
};

export function SettingsEditor({ initial, canEdit, url, locale, heroSlots, logoItem, allowUpload }: SettingsEditorProps) {
  const [state, formAction, pending] = useActionState(
    updateSettings,
    {} as SettingsFormState,
  );
  const [values, setValues] = useState<SettingsFormValues>(initial);
  const savedRef = useRef<HTMLDivElement>(null);
  const fieldErrors = state.fieldErrors ?? {};

  useEffect(() => {
    if (state.ok && state.saved) savedRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [state.ok, state.saved]);

  function setField<K extends keyof SettingsFormValues>(key: K, value: SettingsFormValues[K]) {
    setValues((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <form action={formAction} className="space-y-10" noValidate>
      {!canEdit && (
        <div
          role="status"
          className="rounded-[var(--radius-blob)] border border-line bg-sand px-4 py-3 text-sm text-ink-soft"
        >
          Your role can view these settings but not change them.
        </div>
      )}

      {state.error && (
        <div
          role="alert"
          className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {state.error}
        </div>
      )}

      {state.ok && state.saved && (
        <div
          ref={savedRef}
          role="status"
          aria-live="polite"
          className="rounded-[var(--radius-blob)] border border-emerald-700/30 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          Settings saved. Changes now appear across the public site.
        </div>
      )}

      {state.ok && state.saved === false && (
        <div
          role="status"
          className="rounded-[var(--radius-blob)] border border-line bg-sand px-4 py-3 text-sm text-ink-soft"
        >
          No changes were made.
        </div>
      )}

      <FormSection title="Firm information">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Firm name"
            htmlFor="siteName"
            error={fieldErrors.siteName}
            hint="Used across the site header, footer and page titles."
          >
            <TextInput
              name="siteName"
              value={values.siteName}
              onChange={(v) => setField("siteName", v)}
              disabled={!canEdit}
              invalid={!!fieldErrors.siteName}
              placeholder="Sure Path Attorneys"
            />
          </Field>
          <Field
            label="Tagline"
            htmlFor="tagline"
            error={fieldErrors.tagline}
            hint="Short descriptor shown in the footer."
          >
            <TextInput
              name="tagline"
              value={values.tagline}
              onChange={(v) => setField("tagline", v)}
              disabled={!canEdit}
              invalid={!!fieldErrors.tagline}
              placeholder="Commercial, Dispute Resolution & Advisory"
            />
          </Field>
        </div>

        <div className="mt-5">
          <Field
            label="Description"
            htmlFor="description"
            error={fieldErrors.description}
            hint="Firm description used in the footer and as the default page description."
          >
            <textarea
              id="description"
              name="description"
              rows={4}
              value={values.description}
              onChange={(e) => setField("description", e.target.value)}
              disabled={!canEdit}
              aria-invalid={!!fieldErrors.description}
              className={inputClass(!!fieldErrors.description)}
            />
          </Field>
        </div>

        <div className="mt-5">
          <Field label="Working hours" htmlFor="businessHours" error={fieldErrors.businessHours}>
            <TextInput
              name="businessHours"
              value={values.businessHours}
              onChange={(v) => setField("businessHours", v)}
              disabled={!canEdit}
              invalid={!!fieldErrors.businessHours}
              placeholder="8:00am – 5:00pm, Monday to Friday"
            />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Site logo">
        <SiteLogoSection
          current={logoItem}
          canEdit={canEdit}
          allowUpload={allowUpload}
          error={fieldErrors.logoMediaId}
        />
      </FormSection>

      <FormSection title="Contact details">
        <div className="grid gap-5 sm:grid-cols-3">
          {ADDRESS_LINE_KEYS.map((key, index) => (
            <Field
              key={key}
              label={`Address line ${index + 1}`}
              htmlFor={key}
              error={fieldErrors[key]}
            >
              <TextInput
                name={key}
                value={values[key]}
                onChange={(v) => setField(key, v)}
                disabled={!canEdit}
                invalid={!!fieldErrors[key]}
                placeholder={["Street address", "Area / landmark", "City, State"][index] ?? ""}
              />
            </Field>
          ))}
        </div>

        <div className="mt-5">
          <Field
            label="Phone numbers"
            htmlFor="phones-0"
            error={fieldErrors.phones}
            hint={`Up to ${ADDRESS_LINE_COUNT === 3 ? "three" : "five"} numbers shown on the contact page and footer.`}
          >
            <ReversibleList
              name="phones"
              values={values.phones}
              onChange={(v) => setField("phones", v)}
              placeholder="+234 803 000 0000"
              allowEmpty
            />
          </Field>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field label="Contact email" htmlFor="email" error={fieldErrors.email}>
            <TextInput
              name="email"
              type="email"
              value={values.email}
              onChange={(v) => setField("email", v)}
              disabled={!canEdit}
              invalid={!!fieldErrors.email}
              placeholder="info@surepathattorneys.example"
            />
          </Field>
          <Field label="Careers email" htmlFor="careersEmail" error={fieldErrors.careersEmail}>
            <TextInput
              name="careersEmail"
              type="email"
              value={values.careersEmail}
              onChange={(v) => setField("careersEmail", v)}
              disabled={!canEdit}
              invalid={!!fieldErrors.careersEmail}
              placeholder="careers@surepathattorneys.example"
            />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Social profiles">
        <p className="text-sm text-ink-faint">
          Leave a field blank to hide that profile. URLs must start with http(s)://.
        </p>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          {SOCIAL_FIELDS.map(({ key, label }) => (
            <Field key={key} label={label} htmlFor={key} error={fieldErrors[key]}>
              <TextInput
                name={key}
                value={values[key]}
                onChange={(v) => setField(key, v)}
                disabled={!canEdit}
                invalid={!!fieldErrors[key]}
                placeholder="https://"
              />
            </Field>
          ))}
        </div>
      </FormSection>

      <FormSection title="Legal">
        <Field
          label="Legal disclaimer"
          htmlFor="legalDisclaimer"
          error={fieldErrors.legalDisclaimer}
          hint="Shown on the public contact page and in the footer."
        >
          <textarea
            id="legalDisclaimer"
            name="legalDisclaimer"
            rows={5}
            value={values.legalDisclaimer}
            onChange={(e) => setField("legalDisclaimer", e.target.value)}
            disabled={!canEdit}
            aria-invalid={!!fieldErrors.legalDisclaimer}
            className={inputClass(!!fieldErrors.legalDisclaimer)}
          />
        </Field>
      </FormSection>

      <FormSection title="Homepage cover images">
        <CoverImagesSection
          slots={heroSlots}
          canEdit={canEdit}
          allowUpload={allowUpload}
          error={fieldErrors.heroImages}
        />
      </FormSection>

      <FormSection title="Public metadata">
        <p className="text-sm text-ink-faint">
          These values come from the deployment environment and cannot be changed here.
        </p>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <Field label="Site URL" htmlFor="url">
            <input id="url" value={url} disabled className={inputClass()} />
          </Field>
          <Field label="Locale" htmlFor="locale">
            <input id="locale" value={locale} disabled className={inputClass()} />
          </Field>
        </div>
      </FormSection>

      {canEdit && (
        <div className="sticky bottom-0 -mx-4 border-t border-line bg-sand px-4 py-3 sm:-mx-6 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-ink-faint" aria-live="polite">
              {state.ok && state.saved
                ? "Settings saved."
                : state.ok && state.saved === false
                  ? "No changes to save."
                  : "Saved settings appear on the public site immediately."}
            </p>
            <AdminButton type="submit" disabled={pending}>
              {pending ? "Saving..." : "Save settings"}
            </AdminButton>
          </div>
        </div>
      )}
    </form>
  );
}

function FormSection({ title, children }: { title: string; children: ReactNode }) {
  const id = title.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="font-serif text-lg text-navy-900">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}