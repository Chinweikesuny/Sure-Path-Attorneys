"use client";

import { useActionState, useState } from "react";
import { MediaKind, MediaVisibility } from "@prisma/client";
import {
  UPLOADABLE_KINDS,
  MEDIA_KIND_LABELS,
  VISIBILITY_LABELS,
  type MediaFormState,
} from "@/lib/admin/media-form";
import { updateMedia } from "@/lib/admin/media-actions";
import { Field, inputClass } from "@/components/admin/team/fields";
import { AdminButton } from "@/components/admin/ui/admin-button";

type MediaEditFormProps = {
  id: string;
  kind: MediaKind;
  visibility: MediaVisibility;
  title: string | null;
  alt: string | null;
  description: string | null;
};

export function MediaEditForm({ id, kind, visibility, title, alt, description }: MediaEditFormProps) {
  const [state, formAction, pending] = useActionState(
    updateMedia,
    {} as MediaFormState,
  );
  const [draft, setDraft] = useState({
    kind,
    visibility,
    title: title ?? "",
    alt: alt ?? "",
    description: description ?? "",
  });

  const isCv = draft.kind === MediaKind.CV;
  const cannotMakePublic = isCv || (kind === MediaKind.CV && draft.kind === MediaKind.CV);
  const fieldErrors = state.fieldErrors ?? {};

  function setField<K extends keyof typeof draft>(key: K, value: (typeof draft)[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function handleKindChange(next: MediaKind) {
    setDraft((prev) => ({
      ...prev,
      kind: next,
      visibility: next === MediaKind.CV ? MediaVisibility.PRIVATE : prev.visibility,
    }));
  }

  return (
    <form action={formAction} className="space-y-5">
      <input type="hidden" name="id" value={id} />

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Category"
          hint={cannotMakePublic ? "CVs must remain private." : undefined}
        >
          <select
            name="kind"
            value={draft.kind}
            onChange={(e) => handleKindChange(e.target.value as MediaKind)}
            className={inputClass(Boolean(fieldErrors.kind))}
          >
            {UPLOADABLE_KINDS.map((k) => (
              <option key={k} value={k}>
                {MEDIA_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Access"
          htmlFor="visibility"
          hint={
            draft.visibility === MediaVisibility.PRIVATE
              ? "Private assets are served via short-lived signed URLs only."
              : undefined
          }
        >
          <select
            id="visibility"
            name="visibility"
            value={draft.visibility}
            onChange={(e) => setField("visibility", e.target.value as MediaVisibility)}
            disabled={cannotMakePublic}
            className={inputClass(Boolean(fieldErrors.visibility))}
          >
            <option value={MediaVisibility.PUBLIC}>{VISIBILITY_LABELS[MediaVisibility.PUBLIC]}</option>
            <option value={MediaVisibility.PRIVATE}>{VISIBILITY_LABELS[MediaVisibility.PRIVATE]}</option>
          </select>
        </Field>
      </div>

      {fieldErrors.visibility && (
        <p role="alert" className="text-xs text-red-700">
          {fieldErrors.visibility}
        </p>
      )}

      <Field
        label="Title"
        htmlFor="title"
        error={fieldErrors.title}
      >
        <input
          id="title"
          name="title"
          type="text"
          value={draft.title}
          onChange={(e) => setField("title", e.target.value)}
          className={inputClass(Boolean(fieldErrors.title))}
          autoComplete="off"
        />
      </Field>

      {!cannotMakePublic && (
        <Field label="Alternative text" htmlFor="alt" error={fieldErrors.alt}>
          <input
            id="alt"
            name="alt"
            type="text"
            value={draft.alt}
            onChange={(e) => setField("alt", e.target.value)}
            className={inputClass(Boolean(fieldErrors.alt))}
            autoComplete="off"
          />
        </Field>
      )}

      <Field label="Description" htmlFor="description" error={fieldErrors.description}>
        <textarea
          id="description"
          name="description"
          value={draft.description}
          onChange={(e) => setField("description", e.target.value)}
          rows={4}
          className={inputClass(Boolean(fieldErrors.description))}
        />
      </Field>

      {state.error && (
        <div role="alert" className="rounded-[var(--radius-blob)] bg-red-600/10 px-4 py-3 text-sm text-red-700">
          {state.error}
        </div>
      )}

      <div className="flex items-center gap-3">
        <AdminButton href="/admin/media" variant="secondary">
          Back
        </AdminButton>
        <AdminButton type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save changes"}
        </AdminButton>
      </div>
    </form>
  );
}