"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PublishStatus, type AdminRole } from "@prisma/client";
import type { PracticeAreaDraft, PracticeAreaFormState } from "@/lib/admin/practice-area-form";
import { slugify } from "@/lib/slugify";
import { hasPermission } from "@/lib/auth/rbac";
import { savePracticeArea } from "@/lib/admin/practice-area-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { Field, TextInput, ReversibleList, inputClass } from "@/components/admin/team/fields";

const STATUS_LABEL: Record<PublishStatus, string> = {
  [PublishStatus.DRAFT]: "Draft",
  [PublishStatus.PUBLISHED]: "Published",
  [PublishStatus.ARCHIVED]: "Archived",
};

type PracticeAreaEditorProps = {
  mode: "create" | "edit";
  initial?: PracticeAreaDraft;
  role: AdminRole;
};

function blankDraft(): PracticeAreaDraft {
  return {
    name: "",
    slug: "",
    summary: "",
    description: "",
    services: [],
    approach: "",
    order: 0,
    provisional: true,
    status: PublishStatus.DRAFT,
    seoTitle: null,
    seoDescription: null,
  };
}

export function PracticeAreaEditor({ mode, initial, role }: PracticeAreaEditorProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(savePracticeArea, {} as PracticeAreaFormState);
  const [draft, setDraft] = useState<PracticeAreaDraft>(initial ?? blankDraft());
  const [slugTouched, setSlugTouched] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const canCreate = hasPermission(role, "PRACTICE_CREATE");
  const canEdit = hasPermission(role, "PRACTICE_EDIT");
  const canPublish = hasPermission(role, "PRACTICE_PUBLISH");
  const canArchive = hasPermission(role, "PRACTICE_DELETE");

  const fieldErrors = state.fieldErrors ?? {};

  function setField<K extends keyof PracticeAreaDraft>(key: K, value: PracticeAreaDraft[K]) {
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

  function submitTrigger(event: React.FormEvent<HTMLFormElement>) {
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const workflow = submitter?.getAttribute("data-status");
    if (workflow === "DRAFT" || workflow === "PUBLISHED" || workflow === "ARCHIVED") {
      setDraft((prev) => ({ ...prev, status: workflow as PublishStatus }));
      const statusInput = formRef.current?.elements.namedItem("status");
      if (statusInput instanceof HTMLInputElement) statusInput.value = workflow;
    }
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={submitTrigger} className="space-y-8" noValidate>
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="status" value={draft.status} />
      <input type="hidden" name="slug" value={draft.slug} />
      <input type="hidden" name="order" value={draft.order} />
      <input type="hidden" name="provisional" value={draft.provisional ? "on" : "off"} />

      {state.error && (
        <div
          role="alert"
          className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {state.error}
        </div>
      )}

      <FormSection title="Practice area">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Name" htmlFor="name" error={fieldErrors.name}>
            <TextInput
              name="name"
              value={draft.name}
              onChange={handleName}
              placeholder="e.g. Corporate & Commercial"
              invalid={!!fieldErrors.name}
            />
          </Field>
          <Field
            label="Slug"
            htmlFor="slug"
            error={fieldErrors.slug}
            hint="Public URL segment. Leave blank to generate from the name. Changing a published slug breaks old links."
          >
            <input
              id="slug"
              value={draft.slug}
              onChange={(e) => handleSlug(e.target.value)}
              placeholder="corporate-commercial"
              aria-invalid={!!fieldErrors.slug}
              className={inputClass(!!fieldErrors.slug)}
            />
          </Field>
        </div>

        <div className="mt-5">
          <Field
            label="Summary"
            htmlFor="summary"
            error={fieldErrors.summary}
            hint="A short editorial summary shown in the public list and as the SEO fallback."
          >
            <textarea
              id="summary"
              name="summary"
              value={draft.summary}
              onChange={(e) => setField("summary", e.target.value)}
              rows={3}
              aria-invalid={!!fieldErrors.summary}
              className={inputClass(!!fieldErrors.summary)}
            />
          </Field>
        </div>

        <div className="mt-5">
          <Field
            label="Description"
            htmlFor="description"
            error={fieldErrors.description}
            hint="The opening paragraph on the practice-area page."
          >
            <textarea
              id="description"
              name="description"
              value={draft.description}
              onChange={(e) => setField("description", e.target.value)}
              rows={8}
              spellCheck
              aria-invalid={!!fieldErrors.description}
              className={inputClass(!!fieldErrors.description)}
            />
          </Field>
        </div>

        <div className="mt-5">
          <Field
            label="Our approach"
            htmlFor="approach"
            error={fieldErrors.approach}
            hint="A short paragraph on how the firm approaches this discipline."
          >
            <textarea
              id="approach"
              name="approach"
              value={draft.approach}
              onChange={(e) => setField("approach", e.target.value)}
              rows={4}
              spellCheck
              aria-invalid={!!fieldErrors.approach}
              className={inputClass(!!fieldErrors.approach)}
            />
          </Field>
        </div>

        <div className="mt-5">
          <Field
            label="Services within this area"
            htmlFor="services-0"
            error={fieldErrors.services}
            hint="The services listed in the sidebar of the public practice-area page."
          >
            <ReversibleList
              name="services"
              values={draft.services}
              onChange={(values) => setField("services", values)}
              placeholder="e.g. Company incorporation and restructuring"
              allowEmpty
            />
          </Field>
        </div>
      </FormSection>

      <FormSection title="Placement">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Display order"
            htmlFor="order"
            error={fieldErrors.order}
            hint="Lower numbers appear first in the public list."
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

        <div className="mt-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              id="provisional"
              type="checkbox"
              checked={draft.provisional}
              onChange={(e) => setField("provisional", e.target.checked)}
              className="mt-1 h-4 w-4"
            />
            <span>
              <span className="text-sm font-medium text-ink">Provisional placeholder content</span>
              <span className="mt-0.5 block text-xs text-ink-faint">
                Marks content that awaits confirmation by the firm. Untick once the area reflects
                confirmed practice.
              </span>
            </span>
          </label>
        </div>
      </FormSection>

      <FormSection title="Search engine optimisation">
        <p className="mt-1 text-sm text-ink-faint">
          Left blank, these fall back to the name and summary.
        </p>
        <div className="mt-4 grid gap-5">
          <Field label="SEO title" htmlFor="seoTitle">
            <TextInput
              name="seoTitle"
              value={draft.seoTitle ?? ""}
              onChange={(v) => setField("seoTitle", v || null)}
              placeholder={"Corporate & Commercial | Sure Path Attorneys"}
            />
          </Field>
          <Field label="SEO description" htmlFor="seoDescription">
            <textarea
              id="seoDescription"
              name="seoDescription"
              value={draft.seoDescription ?? ""}
              onChange={(e) => setField("seoDescription", e.target.value || null)}
              rows={2}
              className={inputClass()}
            />
          </Field>
        </div>
      </FormSection>

      {/* Status bar */}
      <div className="sticky bottom-0 -mx-4 border-t border-line bg-sand px-4 py-3 sm:-mx-6 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-ink-faint">
            Status: <span className="font-medium text-ink">{STATUS_LABEL[draft.status]}</span>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <AdminButton type="button" variant="secondary" disabled={pending} onClick={() => router.back()}>
              Cancel
            </AdminButton>
            <AdminButton
              type="submit"
              data-status="DRAFT"
              variant="secondary"
              disabled={pending || !(mode === "create" ? canCreate : canEdit)}
            >
              Save draft
            </AdminButton>
            {canPublish && (
              <AdminButton type="submit" data-status="PUBLISHED" disabled={pending}>
                Publish
              </AdminButton>
            )}
            {mode === "edit" && canArchive && (
              <AdminButton type="submit" data-status="ARCHIVED" variant="secondary" disabled={pending}>
                Archive
              </AdminButton>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}

function FormSection({ title, children }: { title: string; children: React.ReactNode }) {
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