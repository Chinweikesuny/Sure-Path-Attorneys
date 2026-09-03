"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { JobStatus, type AdminRole } from "@prisma/client";
import type { JobDraft, JobFormState } from "@/lib/admin/job-form";
import { JOB_TYPE_OPTIONS, JOB_STATUS_OPTIONS } from "@/lib/admin/job-form";
import { slugify } from "@/lib/slugify";
import { hasPermission } from "@/lib/auth/rbac";
import { saveJob } from "@/lib/admin/careers-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { Field, TextInput, ReversibleList, inputClass } from "@/components/admin/team/fields";

const STATUS_LABEL: Record<JobStatus, string> = {
  [JobStatus.DRAFT]: "Draft",
  [JobStatus.PUBLISHED]: "Published",
  [JobStatus.CLOSED]: "Closed",
  [JobStatus.ARCHIVED]: "Archived",
};

type JobEditorProps = {
  mode: "create" | "edit";
  initial?: JobDraft;
  role: AdminRole;
};

function blankDraft(): JobDraft {
  return {
    title: "",
    slug: "",
    department: "",
    location: "",
    type: "FULL_TIME",
    summary: "",
    description: "",
    requirements: [""],
    status: JobStatus.DRAFT,
    publishedAt: null,
    seoTitle: null,
    seoDescription: null,
  };
}

const SELECT_CLASS = (invalid?: boolean) =>
  [
    "w-full appearance-none rounded-[var(--radius-blob)] border bg-paper px-3.5 py-2.5 text-sm text-ink",
    "outline-none transition-colors duration-[var(--duration-fast)] focus:border-gold-500",
    invalid ? "border-red-700" : "border-line",
  ].join(" ");

export function JobEditor({ mode, initial, role }: JobEditorProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveJob, {} as JobFormState);
  const [draft, setDraft] = useState<JobDraft>(initial ?? blankDraft());
  const [slugTouched, setSlugTouched] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const canCreate = hasPermission(role, "CAREER_CREATE");
  const canEdit = hasPermission(role, "CAREER_EDIT");
  const canPublish = hasPermission(role, "CAREER_PUBLISH");
  const canClose = hasPermission(role, "CAREER_DELETE");

  const fieldErrors = state.fieldErrors ?? {};

  function setField<K extends keyof JobDraft>(key: K, value: JobDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function handleTitle(value: string) {
    setDraft((prev) =>
      slugTouched ? { ...prev, title: value } : { ...prev, title: value, slug: slugify(value) },
    );
  }

  function handleSlug(value: string) {
    setSlugTouched(true);
    setDraft((prev) => ({ ...prev, slug: value.trim() }));
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const workflow = submitter?.getAttribute("data-status");
    if (
      workflow === "DRAFT" ||
      workflow === "PUBLISHED" ||
      workflow === "CLOSED" ||
      workflow === "ARCHIVED"
    ) {
      setDraft((prev) => ({ ...prev, status: workflow as JobStatus }));
      const statusInput = formRef.current?.elements.namedItem("status");
      if (statusInput instanceof HTMLInputElement) statusInput.value = workflow;
    }
  }

  return (
    <form ref={formRef} action={formAction} onSubmit={onSubmit} className="space-y-8" noValidate>
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="mode" value={mode} />
      <input type="hidden" name="status" value={draft.status} />
      <input type="hidden" name="slug" value={draft.slug} />

      {state.error && (
        <div
          role="alert"
          className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {state.error}
        </div>
      )}

      {/* Job identity */}
      <FormSection title="Position details">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Title" htmlFor="title" error={fieldErrors.title}>
            <TextInput
              name="title"
              value={draft.title}
              onChange={handleTitle}
              placeholder="e.g. Associate — Corporate & Commercial"
              invalid={!!fieldErrors.title}
            />
          </Field>
          <Field
            label="Slug"
            htmlFor="slug"
            error={fieldErrors.slug}
            hint="Public URL segment. Leave blank to generate from the title. Changing a published slug breaks old links."
          >
            <input
              id="slug"
              value={draft.slug}
              onChange={(e) => handleSlug(e.target.value)}
              placeholder="associate-corporate-commercial"
              aria-invalid={!!fieldErrors.slug}
              className={inputClass(!!fieldErrors.slug)}
            />
          </Field>
        </div>
        <div className="mt-5 grid gap-5 sm:grid-cols-3">
          <Field label="Department" htmlFor="department" error={fieldErrors.department}>
            <TextInput
              name="department"
              value={draft.department}
              onChange={(v) => setField("department", v)}
              placeholder="e.g. Corporate & Commercial"
              invalid={!!fieldErrors.department}
            />
          </Field>
          <Field label="Location" htmlFor="location" error={fieldErrors.location}>
            <TextInput
              name="location"
              value={draft.location}
              onChange={(v) => setField("location", v)}
              placeholder="e.g. Abuja"
              invalid={!!fieldErrors.location}
            />
          </Field>
          <Field label="Job type" htmlFor="type" error={fieldErrors.type}>
            <select
              id="type"
              name="type"
              value={draft.type}
              onChange={(e) => setField("type", e.target.value as JobDraft["type"])}
              className={SELECT_CLASS(!!fieldErrors.type)}
            >
              {JOB_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
      </FormSection>

      {/* Job content */}
      <FormSection title="Content">
        <div className="mt-0">
          <Field
            label="Summary"
            htmlFor="summary"
            error={fieldErrors.summary}
            hint="A brief description shown in job listings and as the SEO fallback."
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
            label="Description (Markdown)"
            htmlFor="description"
            error={fieldErrors.description}
            hint="Full job description in Markdown. Rendered and sanitized on the public site."
          >
            <textarea
              id="description"
              name="description"
              value={draft.description}
              onChange={(e) => setField("description", e.target.value)}
              rows={16}
              spellCheck
              aria-invalid={!!fieldErrors.description}
              className={inputClass(!!fieldErrors.description)}
              placeholder={"## About the Role\n\nDescribe the position here…\n\n## Responsibilities\n\n- Responsibility one\n- Responsibility two"}
            />
          </Field>
        </div>

        <div className="mt-5">
          <Field
            label="Requirements"
            error={fieldErrors.requirements}
            hint="List the key requirements for this position."
          >
            <ReversibleList
              name="requirements"
              values={draft.requirements}
              onChange={(values) => setField("requirements", values)}
              placeholder="e.g. Admission to the Nigerian Bar"
            />
          </Field>
        </div>
      </FormSection>

      {/* SEO */}
      <FormSection title="Search engine optimisation">
        <p className="mt-1 text-sm text-ink-faint">
          Left blank, these fall back to the title and summary. A canonical URL and Open
          Graph tag are generated automatically on the public job page.
        </p>
        <div className="mt-4 grid gap-5">
          <Field label="SEO title" htmlFor="seoTitle">
            <TextInput
              name="seoTitle"
              value={draft.seoTitle ?? ""}
              onChange={(v) => setField("seoTitle", v || null)}
              placeholder={"Job title | Sure Path Attorneys"}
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
            {mode === "edit" && canClose && (
              <AdminButton type="submit" data-status="CLOSED" variant="secondary" disabled={pending}>
                Close
              </AdminButton>
            )}
            {mode === "edit" && canClose && (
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
