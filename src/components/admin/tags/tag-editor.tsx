"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import type { TagDraft, TagFormState } from "@/lib/admin/tag-form";
import { slugify } from "@/lib/slugify";
import { saveTag } from "@/lib/admin/tag-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { Field, TextInput, inputClass } from "@/components/admin/team/fields";

type TagEditorProps = {
  mode: "create" | "edit";
  initial?: TagDraft;
};

function blankDraft(): TagDraft {
  return {
    name: "",
    slug: "",
  };
}

export function TagEditor({ mode, initial }: TagEditorProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveTag, {} as TagFormState);
  const [draft, setDraft] = useState<TagDraft>(initial ?? blankDraft());
  const [slugTouched, setSlugTouched] = useState(false);

  const fieldErrors = state.fieldErrors ?? {};

  function handleName(value: string) {
    setDraft((prev) =>
      slugTouched ? { ...prev, name: value } : { ...prev, name: value, slug: slugify(value) },
    );
  }

  function handleSlug(value: string) {
    setSlugTouched(true);
    setDraft((prev) => ({ ...prev, slug: value.trim() }));
  }

  return (
    <form action={formAction} className="space-y-8" noValidate>
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="slug" value={draft.slug} />

      {state.error && (
        <div
          role="alert"
          className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {state.error}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Name" htmlFor="name" error={fieldErrors.name}>
          <TextInput
            name="name"
            value={draft.name}
            onChange={handleName}
            placeholder="e.g. Corporate Law"
            invalid={!!fieldErrors.name}
          />
        </Field>
        <Field
          label="Slug"
          htmlFor="slug"
          error={fieldErrors.slug}
          hint="Tags are display-only on the public site. Leave blank to generate from the name."
        >
          <input
            id="slug"
            value={draft.slug}
            onChange={(e) => handleSlug(e.target.value)}
            placeholder="corporate-law"
            aria-invalid={!!fieldErrors.slug}
            className={inputClass(!!fieldErrors.slug)}
          />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-6">
        <AdminButton type="button" variant="secondary" disabled={pending} onClick={() => router.back()}>
          Cancel
        </AdminButton>
        <AdminButton type="submit" disabled={pending}>
          {mode === "create" ? "Create tag" : "Save tag"}
        </AdminButton>
      </div>
    </form>
  );
}