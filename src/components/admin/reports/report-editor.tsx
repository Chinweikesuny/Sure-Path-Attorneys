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
  /**
   * Phase 8 — Media Library options for the cover/PDF pickers and the author
   * list (byline). Loaded on the server (REPORT_CREATE/EDIT and REPORT_VIEW).
   */
  reportMedia?: {
    id: string;
    title: string | null;
    originalFilename: string | null;
    mimeType: string | null;
    visibility: string;
    url: string;
  }[];
  authors?: { id: string; name: string; position: string }[];
};

function blankDraft(): ReportDraft {
  return {
    title: "",
    slug: "",
    issueLabel: "",
    summary: "",
    body: "",
    status: PublishStatus.DRAFT,
    authorId: null,
    issueDate: null,
    issueNumber: null,
    isPremium: false,
    coverUrl: null,
    coverMediaId: null,
    pdfUrl: null,
    pdfMediaId: null,
    pdfLabel: null,
    seoTitle: null,
    seoDescription: null,
  };
}

export function ReportEditor({ mode, initial, role, reportMedia = [], authors = [] }: ReportEditorProps) {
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

  function dateValue(value: string | null): string {
    // Store/emit ISO date (YYYY-MM-DD) for the hidden field.
    return value ?? "";
  }

  const coverMedia = reportMedia.find((m) => m.id === draft.coverMediaId);
  const pdfMedia = reportMedia.find((m) => m.id === draft.pdfMediaId);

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
      <input type="hidden" name="issueDate" value={dateValue(draft.issueDate)} />
      <input type="hidden" name="issueNumber" value={draft.issueNumber ?? ""} />
      <input type="hidden" name="isPremium" value={draft.isPremium ? "true" : "false"} />
      <input type="hidden" name="coverMediaId" value={draft.coverMediaId ?? ""} />
      <input type="hidden" name="pdfMediaId" value={draft.pdfMediaId ?? ""} />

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

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field
            label="Issue number"
            htmlFor="issueNumber"
            error={fieldErrors.issueNumber}
            hint="Optional, e.g. 12."
          >
            <input
              id="issueNumber"
              type="number"
              min={1}
              value={draft.issueNumber ?? ""}
              onChange={(e) => setField("issueNumber", e.target.value)}
              aria-invalid={!!fieldErrors.issueNumber}
              className={inputClass(!!fieldErrors.issueNumber)}
            />
          </Field>
          <Field
            label="Issue date"
            htmlFor="issueDate"
            error={fieldErrors.issueDate}
            hint="Optional — when the edition is dated, e.g. the month it covers."
          >
            <input
              id="issueDate"
              type="date"
              value={dateValue(draft.issueDate)}
              onChange={(e) => setField("issueDate", e.target.value || null)}
              aria-invalid={!!fieldErrors.issueDate}
              className={inputClass(!!fieldErrors.issueDate)}
            />
          </Field>
        </div>

        {authors.length > 0 && (
          <div className="mt-5">
            <Field
              label="Author / byline"
              htmlFor="authorId"
              error={fieldErrors.authorId}
              hint="Optional — shown as the report byline and in article metadata."
            >
              <select
                id="authorId"
                name="authorId"
                value={draft.authorId ?? ""}
                onChange={(e) => setField("authorId", e.target.value || null)}
                className={inputClass(!!fieldErrors.authorId)}
              >
                <option value="">No author</option>
                {authors.map((author) => (
                  <option key={author.id} value={author.id}>
                    {author.name}
                    {author.position ? ` — ${author.position}` : ""}
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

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

      {/* Media */}
      <FormSection title="Media">
        <div className="grid gap-5">
          <Field
            label="Cover image"
            htmlFor="coverMediaId"
            error={fieldErrors.coverMediaId}
            hint="Choose a Monthly Report cover asset from the Media Library, or add a cover URL below. Cover media must be public (it renders on the public site)."
          >
            <select
              id="coverMediaId"
              value={draft.coverMediaId ?? ""}
              onChange={(e) => setField("coverMediaId", e.target.value || null)}
              aria-invalid={!!fieldErrors.coverMediaId}
              className={inputClass(!!fieldErrors.coverMediaId)}
            >
              <option value="">No cover asset</option>
              {reportMedia.map((media) => (
                <option key={media.id} value={media.id} disabled={media.visibility !== "PUBLIC"}>
                  {media.title ?? media.originalFilename ?? media.id}
                  {media.visibility !== "PUBLIC" ? " (private — unavailable)" : ""}
                </option>
              ))}
            </select>
            {coverMedia && (
              <div className="mt-3 flex items-center gap-4">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={coverMedia.url}
                  alt=""
                  className="h-20 w-16 rounded-[var(--radius-blob)] border border-line object-cover"
                />
                <span className="text-xs text-ink-faint">Selected cover asset</span>
              </div>
            )}
          </Field>

          <Field
            label="Cover image URL (legacy)"
            htmlFor="coverUrl"
            hint="Reference to a public URL (optional). Usually left blank when a cover asset is selected above."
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

      {/* PDF */}
      <FormSection title="PDF edition">
        <div className="mt-1">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={draft.isPremium}
              onChange={(e) => setField("isPremium", e.target.checked)}
              className="mt-1 h-4 w-4"
            />
            <span>
              <span className="text-sm font-medium text-ink">Premium (gated) download</span>
              <span className="mt-0.5 block text-xs text-ink-faint">
                Visitors must complete a short lead-capture form, then receive a short-lived signed
                download link. The PDF is stored as a PRIVATE asset and is never publicly reachable.
              </span>
            </span>
          </label>
        </div>

        <div className="mt-5">
          <Field
            label={draft.isPremium ? "Premium PDF asset" : "PDF asset"}
            htmlFor="pdfMediaId"
            error={fieldErrors.pdfMediaId}
            hint={
              draft.isPremium
                ? "Choose the PRIVATE Monthly Report PDF asset. Only private assets appear here for premium editions."
                : "Choose a PUBLIC Monthly Report PDF asset, or add a PDF URL below."
            }
          >
            <select
              id="pdfMediaId"
              value={draft.pdfMediaId ?? ""}
              onChange={(e) => setField("pdfMediaId", e.target.value || null)}
              aria-invalid={!!fieldErrors.pdfMediaId}
              className={inputClass(!!fieldErrors.pdfMediaId)}
            >
              <option value="">No PDF asset</option>
              {reportMedia
                .filter((media) => (draft.isPremium ? media.visibility === "PRIVATE" : media.visibility === "PUBLIC"))
                .map((media) => (
                  <option key={media.id} value={media.id}>
                    {media.title ?? media.originalFilename ?? media.id}
                    {media.mimeType ? ` (${media.mimeType})` : ""}
                  </option>
                ))}
            </select>
            {pdfMedia && (
              <p className="mt-2 text-xs text-ink-faint">Selected PDF asset: {pdfMedia.originalFilename ?? pdfMedia.title}</p>
            )}
          </Field>
        </div>

        {!draft.isPremium && (
          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <Field
              label="PDF URL (legacy)"
              htmlFor="pdfUrl"
              error={fieldErrors.pdfUrl}
              hint="A public https/http URL (optional for non-premium editions). Hidden for premium editions — their PDFs are private."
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
        )}
      </FormSection>

      {/* SEO */}
      <FormSection title="Search engine optimisation">
        <p className="mt-1 text-sm text-ink-faint">
          Left blank, these fall back to the title and summary. Article Open Graph metadata and a
          canonical URL are generated automatically on the public report page.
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
            {draft.isPremium && (
              <span className="ml-2 text-gold-600">· Premium edition</span>
            )}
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