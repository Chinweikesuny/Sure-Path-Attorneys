"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PublishStatus, type AdminRole } from "@prisma/client";
import type { ReportDraft, ReportFormState } from "@/lib/admin/report-form";
import { slugify } from "@/lib/slugify";
import { hasPermission } from "@/lib/auth/rbac";
import { saveReport } from "@/lib/admin/report-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { Field, TextInput, inputClass } from "@/components/admin/team/fields";

const STATUS_LABEL: Record<PublishStatus, string> = {
  [PublishStatus.DRAFT]: "Draft",
  [PublishStatus.PUBLISHED]: "Published",
  [PublishStatus.ARCHIVED]: "Archived",
};

type ReportEditorProps = {
  mode: "create" | "edit";
  initial?: ReportDraft;
  role: AdminRole;
};

function blankDraft(): ReportDraft {
  return {
    title: "",
    slug: "",
    issueLabel: "",
    summary: "",
    body: "",
    status: PublishStatus.DRAFT,
    coverUrl: null,
    pdfUrl: null,
    pdfLabel: null,
    seoTitle: null,
    seoDescription: null,
  };
}

export function ReportEditor({ mode, initial, role }: ReportEditorProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveReport, {} as ReportFormState);
  const [draft, setDraft] = useState<ReportDraft>(initial ?? blankDraft());
  const [slugTouched, setSlugTouched] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const canCreate = hasPermission(role, "REPORT_CREATE");
  const canEdit = hasPermission(role, "REPORT_EDIT");
  const canPublish = hasPermission(role, "REPORT_PUBLISH");
  const canArchive = hasPermission(role, "REPORT_DELETE");

  const fieldErrors = state.fieldErrors ?? {};

  function setField<K extends keyof ReportDraft>(key: K, value: ReportDraft[K]) {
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

  /** Set the hidden status input to the workflow of the button that was pressed. */
  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const workflow = submitter?.getAttribute("data-status");
    if (workflow === "DRAFT" || workflow === "PUBLISHED" || workflow === "ARCHIVED") {
      setDraft((prev) => ({ ...prev, status: workflow as PublishStatus }));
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

      {/* Report */}
      <FormSection title="Report">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Title" htmlFor="title" error={fieldErrors.title}>
            <TextInput
              name="title"
              value={draft.title}
              onChange={handleTitle}
              placeholder="e.g. The Regulatory Horizon"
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
              placeholder="the-regulatory-horizon"
              aria-invalid={!!fieldErrors.slug}
              className={inputClass(!!fieldErrors.slug)}
            />
          </Field>
        </div>

        <div className="mt-5">
          <Field
            label="Edition / issue label"
            htmlFor="issueLabel"
            error={fieldErrors.issueLabel}
            hint="e.g. August 2026 — shown across the report surfaces."
          >
            <TextInput
              name="issueLabel"
              value={draft.issueLabel}
              onChange={(v) => setField("issueLabel", v)}
              placeholder="August 2026"
              invalid={!!fieldErrors.issueLabel}
            />
          </Field>
        </div>

        <div className="mt-5">
          <Field
            label="Summary"
            htmlFor="summary"
            error={fieldErrors.summary}
            hint="A short editorial summary shown on cards and as the SEO fallback."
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
            label="Body (Markdown)"
            htmlFor="body"
            error={fieldErrors.body}
            hint="Write in Markdown — headings, lists, links and blockquotes. Rendered and sanitized on the public site."
          >
            <textarea
              id="body"
              name="body"
              value={draft.body}
              onChange={(e) => setField("body", e.target.value)}
              rows={16}
              spellCheck
              aria-invalid={!!fieldErrors.body}
              className={inputClass(!!fieldErrors.body)}
              placeholder={"## Introduction\n\nStart writing the report here…"}
            />
          </Field>
        </div>
      </FormSection>

      {/* PDF */}
      <FormSection title="PDF edition">
        <p className="mt-1 text-sm text-ink-faint">
          The PDF asset is referenced by its object-storage public URL only — no
          binaries are stored in the database. Upload infrastructure is not
          configured yet, so add the URL once the file is hosted.
        </p>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <Field
            label="PDF URL"
            htmlFor="pdfUrl"
            error={fieldErrors.pdfUrl}
            hint="https://assets.surepath.ng/reports/… (https or http)."
          >
            <TextInput
              name="pdfUrl"
              value={draft.pdfUrl ?? ""}
              onChange={(v) => setField("pdfUrl", v || null)}
              placeholder="https://assets.surepath.ng/reports/august-2026.pdf"
              invalid={!!fieldErrors.pdfUrl}
            />
          </Field>
          <Field label="PDF label" htmlFor="pdfLabel" hint="Optional link text, e.g. Download PDF (2.4 MB).">
            <TextInput
              name="pdfLabel"
              value={draft.pdfLabel ?? ""}
              onChange={(v) => setField("pdfLabel", v || null)}
              placeholder="Download PDF"
            />
          </Field>
        </div>
      </FormSection>

      {/* Media */}
      <FormSection title="Media">
        <div className="grid gap-5 sm:grid-cols-1">
          <Field
            label="Cover image URL"
            htmlFor="coverUrl"
            hint="Reference to the object-storage public URL (optional, used as the Open Graph image)."
          >
            <TextInput
              name="coverUrl"
              value={draft.coverUrl ?? ""}
              onChange={(v) => setField("coverUrl", v || null)}
              placeholder="https://assets.surepath.ng/reports/cover.jpg"
            />
          </Field>
        </div>
      </FormSection>

      {/* SEO */}
      <FormSection title="Search engine optimisation">
        <p className="mt-1 text-sm text-ink-faint">
          Left blank, these fall back to the title and summary. A canonical URL and Open
          Graph tag are generated automatically on the public report page.
        </p>
        <div className="mt-4 grid gap-5">
          <Field label="SEO title" htmlFor="seoTitle">
            <TextInput
              name="seoTitle"
              value={draft.seoTitle ?? ""}
              onChange={(v) => setField("seoTitle", v || null)}
              placeholder={"Report title | Sure Path Attorneys"}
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
