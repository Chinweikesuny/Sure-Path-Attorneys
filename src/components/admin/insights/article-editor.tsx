"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PublishStatus, type AdminRole } from "@prisma/client";
import type {
  ArticleDraft,
  ArticleFormState,
  AuthorOption,
  CategoryOption,
  TagOption,
} from "@/lib/admin/article-form";
import type { MediaPickerItem } from "@/lib/admin/media-picker";
import { slugify } from "@/lib/slugify";
import { hasPermission } from "@/lib/auth/rbac";
import { saveArticle } from "@/lib/admin/insights-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { Field, TextInput, inputClass } from "@/components/admin/team/fields";
import { MediaPickerField } from "@/components/admin/media/media-picker-field";
import { MarkdownToolbar } from "@/components/admin/ui/markdown-toolbar";

const STATUS_LABEL: Record<PublishStatus, string> = {
  [PublishStatus.DRAFT]: "Draft",
  [PublishStatus.PUBLISHED]: "Published",
  [PublishStatus.ARCHIVED]: "Archived",
};

type ArticleEditorProps = {
  mode: "create" | "edit";
  initial?: ArticleDraft;
  /** Pre-resolved cover image (present when the draft references a Media row). */
  initialCover?: MediaPickerItem | null;
  authorOptions: AuthorOption[];
  categoryOptions: CategoryOption[];
  tagOptions: TagOption[];
  role: AdminRole;
};

function blankDraft(): ArticleDraft {
  return {
    title: "",
    slug: "",
    excerpt: "",
    body: "",
    authorId: "",
    categoryId: "",
    tagIds: [],
    status: PublishStatus.DRAFT,
    coverUrl: null,
    coverMediaId: null,
    coverImageMode: "preserve",
    coverAlt: null,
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

export function ArticleEditor({
  mode,
  initial,
  initialCover = null,
  authorOptions,
  categoryOptions,
  tagOptions,
  role,
}: ArticleEditorProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveArticle, {} as ArticleFormState);
  const [draft, setDraft] = useState<ArticleDraft>(initial ?? blankDraft());
  const [coverItem, setCoverItem] = useState<MediaPickerItem | null>(initialCover);
  const [slugTouched, setSlugTouched] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const canCreate = hasPermission(role, "INSIGHT_CREATE");
  const canEdit = hasPermission(role, "INSIGHT_EDIT");
  const canPublish = hasPermission(role, "INSIGHT_PUBLISH");
  const canArchive = hasPermission(role, "INSIGHT_DELETE");
  const canBrowseMedia = hasPermission(role, "MEDIA_VIEW");
  const canUploadMedia = hasPermission(role, "MEDIA_UPLOAD");

  const fieldErrors = state.fieldErrors ?? {};

  function setField<K extends keyof ArticleDraft>(key: K, value: ArticleDraft[K]) {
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

  function toggleTag(id: string) {
    setDraft((prev) => ({
      ...prev,
      tagIds: prev.tagIds.includes(id) ? prev.tagIds.filter((t) => t !== id) : [...prev.tagIds, id],
    }));
  }

  function handleCoverSelect(item: MediaPickerItem) {
    setCoverItem(item);
    setDraft((prev) => ({
      ...prev,
      coverMediaId: item.id,
      coverImageMode: "select",
      coverUrl: item.url,
    }));
  }

  function handleCoverRemove() {
    setCoverItem(null);
    setDraft((prev) => {
      const hadFk = Boolean(initial?.coverMediaId);
      return {
        ...prev,
        coverMediaId: null,
        // Removing a previously-saved library selection must clear it server-side;
        // a legacy-only row just returns to "preserve" (nothing persisted).
        coverImageMode: hadFk ? "clear" : "preserve",
        coverUrl: initial?.coverUrl ?? null,
      };
    });
  }

  function handleLegacyCoverUrl(value: string | null) {
    // Legacy editing is only surfaced when the article has no library FK, so
    // "preserve" keeps exactly the text the editor submits.
    setDraft((prev) => ({
      ...prev,
      coverMediaId: null,
      coverImageMode: "preserve",
      coverUrl: value,
    }));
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
      <input type="hidden" name="coverUrl" value={draft.coverUrl ?? ""} />
      <input type="hidden" name="coverMediaId" value={draft.coverMediaId ?? ""} />
      <input type="hidden" name="coverImageMode" value={draft.coverImageMode} />

      {state.error && (
        <div
          role="alert"
          className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {state.error}
        </div>
      )}

      {/* Article */}
      <FormSection title="Article">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Title" htmlFor="title" error={fieldErrors.title}>
            <TextInput
              name="title"
              value={draft.title}
              onChange={handleTitle}
              placeholder="e.g. The Business Judgment Rule in Nigeria"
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
              placeholder="the-business-judgment-rule"
              aria-invalid={!!fieldErrors.slug}
              className={inputClass(!!fieldErrors.slug)}
            />
          </Field>
        </div>

        <div className="mt-5">
          <Field
            label="Excerpt / summary"
            htmlFor="excerpt"
            error={fieldErrors.excerpt}
            hint="Two to three sentences shown on cards and as the SEO fallback."
          >
            <textarea
              id="excerpt"
              name="excerpt"
              value={draft.excerpt}
              onChange={(e) => setField("excerpt", e.target.value)}
              rows={3}
              aria-invalid={!!fieldErrors.excerpt}
              className={inputClass(!!fieldErrors.excerpt)}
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
            <MarkdownToolbar
              textareaRef={bodyRef}
              value={draft.body}
              onChange={(v) => setField("body", v)}
            />
            <textarea
              id="body"
              ref={bodyRef}
              name="body"
              value={draft.body}
              onChange={(e) => setField("body", e.target.value)}
              rows={16}
              spellCheck
              aria-invalid={!!fieldErrors.body}
              className={`${inputClass(!!fieldErrors.body)} rounded-t-none border-t-0`}
              placeholder={"## Introduction\n\nStart writing your analysis here…"}
            />
          </Field>
        </div>
      </FormSection>

      {/* Classification */}
      <FormSection title="Classification">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Author" htmlFor="authorId" error={fieldErrors.authorId}>
            <select
              id="authorId"
              name="authorId"
              value={draft.authorId}
              onChange={(e) => setField("authorId", e.target.value)}
              aria-invalid={!!fieldErrors.authorId}
              className={SELECT_CLASS(!!fieldErrors.authorId)}
            >
              <option value="">Select an author…</option>
              {authorOptions.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Category" htmlFor="categoryId" error={fieldErrors.categoryId}>
            <select
              id="categoryId"
              name="categoryId"
              value={draft.categoryId}
              onChange={(e) => setField("categoryId", e.target.value)}
              aria-invalid={!!fieldErrors.categoryId}
              className={SELECT_CLASS(!!fieldErrors.categoryId)}
            >
              <option value="">Select a category…</option>
              {categoryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="mt-5">
          <Field label="Tags" error={fieldErrors.tagIds} hint="Choose any number of tags to group related insights.">
            {tagOptions.length === 0 ? (
              <p className="text-xs text-ink-faint">No tags are available yet.</p>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {tagOptions.map((tag) => {
                  const active = draft.tagIds.includes(tag.id);
                  return (
                    <li key={tag.id}>
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleTag(tag.id)}
                        className={
                          active
                            ? "rounded-full border border-navy-800 bg-navy-800 px-3 py-1 text-xs font-medium text-paper transition-colors"
                            : "rounded-full border border-line bg-paper px-3 py-1 text-xs text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
                        }
                      >
                        {tag.name}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
            {draft.tagIds.map((id) => (
              <input key={id} type="hidden" name="tagIds" value={id} />
            ))}
          </Field>
        </div>
      </FormSection>

      {/* Media */}
      <FormSection title="Media">
        <div className="grid gap-5 sm:grid-cols-2">
          <MediaPickerField
            label="Cover image"
            placement="article-cover"
            selected={coverItem}
            onChange={(item) => (item ? handleCoverSelect(item) : handleCoverRemove())}
            allowBrowse={canBrowseMedia}
            allowUpload={canUploadMedia}
            canUseLegacyUrl={!initial?.coverMediaId}
            legacyUrl={draft.coverUrl}
            onLegacyUrlChange={handleLegacyCoverUrl}
            error={fieldErrors.coverMediaId}
            hint="Public images from the media library; selected images are re-validated before saving."
          />
          <Field label="Cover alt text" htmlFor="coverAlt">
            <TextInput
              name="coverAlt"
              value={draft.coverAlt ?? ""}
              onChange={(v) => setField("coverAlt", v || null)}
              placeholder="e.g. Courtroom at the Supreme Court of Nigeria"
            />
          </Field>
        </div>
      </FormSection>

      {/* SEO */}
      <FormSection title="Search engine optimisation">
        <p className="mt-1 text-sm text-ink-faint">
          Left blank, these fall back to the title and excerpt. A canonical URL and Open
          Graph tag are generated automatically on the public article page.
        </p>
        <div className="mt-4 grid gap-5">
          <Field label="SEO title" htmlFor="seoTitle">
            <TextInput
              name="seoTitle"
              value={draft.seoTitle ?? ""}
              onChange={(v) => setField("seoTitle", v || null)}
              placeholder={"Article title | Sure Path Attorneys"}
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