"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import type { CategoryDraft, CategoryFormState } from "@/lib/admin/category-form";
import { slugify } from "@/lib/slugify";
import { saveCategory } from "@/lib/admin/category-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { Field, TextInput, inputClass } from "@/components/admin/team/fields";

type CategoryEditorProps = {
  mode: "create" | "edit";
  initial?: CategoryDraft;
};

function blankDraft(): CategoryDraft {
  return {
    name: "",
    slug: "",
    order: 0,
  };
}

export function CategoryEditor({ mode, initial }: CategoryEditorProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveCategory, {} as CategoryFormState);
  const [draft, setDraft] = useState<CategoryDraft>(initial ?? blankDraft());
  const [slugTouched, setSlugTouched] = useState(false);

  const fieldErrors = state.fieldErrors ?? {};

  function setField<K extends keyof CategoryDraft>(key: K, value: CategoryDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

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
      <input type="hidden" name="order" value={draft.order} />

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
            placeholder="e.g. Legal Updates"
            invalid={!!fieldErrors.name}
          />
        </Field>
        <Field
          label="Slug"
          htmlFor="slug"
          error={fieldErrors.slug}
          hint="Used in the public category URL. Leave blank to generate from the name."
        >
          <input
            id="slug"
            value={draft.slug}
            onChange={(e) => handleSlug(e.target.value)}
            placeholder="legal-updates"
            aria-invalid={!!fieldErrors.slug}
            className={inputClass(!!fieldErrors.slug)}
          />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field
          label="Display order"
          htmlFor="order"
          error={fieldErrors.order}
          hint="Lower numbers appear first in the public Insights filter. Use the up/down controls on the list to reorder."
        >
          <input
            id="order"
            type="number"
            min={0}
            value={draft.order}
            onChange={(e) => setField("order", Number.parseInt(e.target.value, 10) || 0)}
            aria-invalid={!!fieldErrors.order}
            className={inputClass(!!fieldErrors.order)}
          />
        </Field>
      </div>

      <div className="flex flex-wrap items-center gap-3 border-t border-line pt-6">
        <AdminButton type="button" variant="secondary" disabled={pending} onClick={() => router.back()}>
          Cancel
        </AdminButton>
        <AdminButton type="submit" disabled={pending}>
          {mode === "create" ? "Create category" : "Save category"}
        </AdminButton>
      </div>
    </form>
  );
}