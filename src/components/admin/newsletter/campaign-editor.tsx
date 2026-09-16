"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveCampaign, type CampaignFormState } from "@/lib/admin/campaign-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { Field, TextInput, inputClass } from "@/components/admin/team/fields";
import { CampaignEmailPreview } from "@/components/admin/newsletter/campaign-email-preview";
import { MarkdownToolbar } from "@/components/admin/ui/markdown-toolbar";

export type CampaignDraft = {
  id?: string;
  title: string;
  subject: string;
  bodyMarkdown: string;
};

const TITLE_MAX = 120;
const SUBJECT_MAX = 200;

function Counter({ value, max }: { value: string; max: number }) {
  const over = value.length > max;
  return (
    <p
      aria-live="polite"
      className={over ? "mt-1.5 text-xs text-red-700" : "mt-1.5 text-xs text-ink-faint"}
    >
      {value.length}/{max}
    </p>
  );
}

type CampaignEditorProps = {
  mode: "create" | "edit";
  initial?: CampaignDraft;
};

export function CampaignEditor({ mode, initial }: CampaignEditorProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveCampaign, {} as CampaignFormState);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [subject, setSubject] = useState(initial?.subject ?? "");
  const [body, setBody] = useState(initial?.bodyMarkdown ?? "");
  const [showPreview, setShowPreview] = useState(false);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  const fieldErrors = state.fieldErrors ?? {};

  async function onChange(e: React.FormEvent<HTMLFormElement>) {
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    if (submitter?.getAttribute("data-preview") === "toggle") {
      e.preventDefault();
      setShowPreview((prev) => !prev);
    }
  }

  return (
    <form
      action={formAction}
      onSubmit={onChange}
      className="space-y-8"
      noValidate
    >
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <input type="hidden" name="mode" value={mode} />

      {state.error && (
        <div
          role="alert"
          className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {state.error}
        </div>
      )}

      <FormSection title="Campaign">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Title" htmlFor="title" error={fieldErrors.title} hint="Internal label for the team.">
            <TextInput
              name="title"
              value={title}
              onChange={setTitle}
              placeholder="e.g. August 2026 Legal Update"
              invalid={!!fieldErrors.title}
            />
            <Counter value={title} max={TITLE_MAX} />
          </Field>
          <Field label="Email subject" htmlFor="subject" error={fieldErrors.subject} hint="The subject line recipients see.">
            <TextInput
              name="subject"
              value={subject}
              onChange={setSubject}
              placeholder="e.g. August 2026 Legal Update — key developments"
              invalid={!!fieldErrors.subject}
            />
            <Counter value={subject} max={SUBJECT_MAX} />
          </Field>
        </div>

        <div className="mt-5">
          <div className="flex items-center justify-between">
            <Field
              label="Body (Markdown)"
              htmlFor="body"
              error={fieldErrors.bodyMarkdown}
              hint="Headings, lists, links and blockquotes. Sanitized before sending."
            >
              <MarkdownToolbar
                textareaRef={bodyRef}
                value={body}
                onChange={setBody}
              />
              <textarea
                id="body"
                ref={bodyRef}
                name="bodyMarkdown"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={16}
                spellCheck
                aria-invalid={!!fieldErrors.bodyMarkdown}
                className={`${inputClass(!!fieldErrors.bodyMarkdown)} rounded-t-none border-t-0`}
                placeholder={"## Highlights\n\n- Item one\n- Item two\n\nRead more: [link](https://example.com)"}
              />
            </Field>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <AdminButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowPreview((prev) => !prev)}
            >
              {showPreview ? "Hide preview" : "Preview email"}
            </AdminButton>
          </div>

          {showPreview && (
            <div className="mt-3">
              <CampaignEmailPreview subject={subject} body={body} />
            </div>
          )}
        </div>
      </FormSection>

      <div className="sticky bottom-0 -mx-4 border-t border-line bg-sand px-4 py-3 sm:-mx-6 sm:px-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-ink-faint">
            Saved as a draft. You can preview and send from the campaign&rsquo;s page.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <AdminButton type="button" variant="secondary" disabled={pending} onClick={() => router.back()}>
              Cancel
            </AdminButton>
            <AdminButton type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save draft"}
            </AdminButton>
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
