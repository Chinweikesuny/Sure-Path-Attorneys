"use client";

import { useActionState, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { PublishStatus, type AdminRole } from "@prisma/client";
import type {
  PracticeAreaOption,
  TeamFormState,
  TeamMemberDraft,
} from "@/lib/admin/team-form";
import type { MediaPickerItem } from "@/lib/admin/media-picker";
import { slugify } from "@/lib/slugify";
import { hasPermission } from "@/lib/auth/rbac";
import { saveTeamMember } from "@/lib/admin/team-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { Field, TextInput, ReversibleList, inputClass } from "@/components/admin/team/fields";
import { PracticeAreaChecklist } from "@/components/admin/team/practice-area-checklist";
import { MediaPickerField } from "@/components/admin/media/media-picker-field";

const STATUS_LABEL: Record<PublishStatus, string> = {
  [PublishStatus.DRAFT]: "Draft",
  [PublishStatus.PUBLISHED]: "Published",
  [PublishStatus.ARCHIVED]: "Archived",
};

type TeamMemberFormProps = {
  mode: "create" | "edit";
  initial?: TeamMemberDraft;
  /** Resolved from the row's existing photoMediaId for the picker preview. */
  initialPhoto?: MediaPickerItem | null;
  practiceAreaOptions: PracticeAreaOption[];
  role: AdminRole;
};

function blankDraft(): TeamMemberDraft {
  return {
    name: "",
    slug: "",
    title: "",
    position: "",
    shortBio: "",
    bio: "",
    education: [""],
    qualifications: [""],
    memberships: [""],
    publications: [""],
    barAdmissions: [""],
    languages: [""],
    email: null,
    photoUrl: null,
    photoMediaId: null,
    photoImageMode: "preserve",
    photoAlt: null,
    featured: false,
    order: 0,
    status: PublishStatus.DRAFT,
    seoTitle: null,
    seoDescription: null,
    practiceAreaIds: [],
  };
}

export function TeamMemberForm({
  mode,
  initial,
  initialPhoto = null,
  practiceAreaOptions,
  role,
}: TeamMemberFormProps) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(saveTeamMember, {} as TeamFormState);
  const [draft, setDraft] = useState<TeamMemberDraft>(initial ?? blankDraft());
  const [photoItem, setPhotoItem] = useState<MediaPickerItem | null>(initialPhoto);
  const [slugTouched, setSlugTouched] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  const canCreate = hasPermission(role, "TEAM_CREATE");
  const canEdit = hasPermission(role, "TEAM_EDIT");
  const canPublish = hasPermission(role, "TEAM_PUBLISH");
  const canArchive = hasPermission(role, "TEAM_DELETE");
  const canBrowseMedia = hasPermission(role, "MEDIA_VIEW");
  const canUploadMedia = hasPermission(role, "MEDIA_UPLOAD");

  const fieldErrors = state.fieldErrors ?? {};

  function setField<K extends keyof TeamMemberDraft>(key: K, value: TeamMemberDraft[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function handleName(value: string) {
    setDraft((prev) =>
      slugTouched
        ? { ...prev, name: value }
        : { ...prev, name: value, slug: slugify(value) },
    );
  }

  function handleSlug(value: string) {
    setSlugTouched(true);
    setDraft((prev) => ({ ...prev, slug: value.trim() }));
  }

  function handlePhotoSelect(item: MediaPickerItem) {
    setPhotoItem(item);
    setDraft((prev) => ({
      ...prev,
      photoMediaId: item.id,
      photoImageMode: "select",
      photoUrl: item.url,
    }));
  }

  function handlePhotoRemove() {
    setPhotoItem(null);
    setDraft((prev) => {
      const hadFk = Boolean(initial?.photoMediaId);
      return {
        ...prev,
        photoMediaId: null,
        // Removing a previously-saved library selection must clear it server-side;
        // a legacy-only row just returns to "preserve" (nothing persisted).
        photoImageMode: hadFk ? "clear" : "preserve",
        photoUrl: initial?.photoUrl ?? null,
      };
    });
  }

  function handleLegacyPhotoUrl(value: string | null) {
    // Legacy editing is only surfaced when the profile has no library FK, so
    // "preserve" keeps exactly the text the editor submits.
    setDraft((prev) => ({
      ...prev,
      photoMediaId: null,
      photoImageMode: "preserve",
      photoUrl: value,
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
      <input type="hidden" name="featured" value={draft.featured ? "on" : ""} />
      <input type="hidden" name="photoUrl" value={draft.photoUrl ?? ""} />
      <input type="hidden" name="photoMediaId" value={draft.photoMediaId ?? ""} />
      <input type="hidden" name="photoImageMode" value={draft.photoImageMode} />

      {state.error && (
        <div
          role="alert"
          className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {state.error}
        </div>
      )}

      {/* Identity */}
      <FormSection title="Identity">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Full name" htmlFor="name" error={fieldErrors.name}>
            <TextInput
              name="name"
              value={draft.name}
              onChange={handleName}
              placeholder="e.g. Adaeze O. Chukwu"
              invalid={!!fieldErrors.name}
            />
          </Field>
          <Field
            label="Slug"
            htmlFor="slug"
            error={fieldErrors.slug}
            hint="Public URL segment. Leave blank to generate from the name."
          >
            <input
              id="slug"
              value={draft.slug}
              onChange={(e) => handleSlug(e.target.value)}
              placeholder="adaeze-o-chukwu"
              aria-invalid={!!fieldErrors.slug}
              className={inputClass(!!fieldErrors.slug)}
            />
          </Field>
        </div>
      </FormSection>

      {/* Professional information */}
      <FormSection title="Professional information">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Position / title" htmlFor="title" error={fieldErrors.title}>
            <TextInput
              name="title"
              value={draft.title}
              onChange={(v) => setField("title", v)}
              placeholder="e.g. Partner"
              invalid={!!fieldErrors.title}
            />
          </Field>
          <Field label="Role / level" htmlFor="position" error={fieldErrors.position}>
            <TextInput
              name="position"
              value={draft.position}
              onChange={(v) => setField("position", v)}
              placeholder="e.g. Head of Commercial Practice"
              invalid={!!fieldErrors.position}
            />
          </Field>
        </div>

        <div className="mt-5">
          <Field
            label="Short biography"
            htmlFor="shortBio"
            error={fieldErrors.shortBio}
            hint="One or two sentences shown on cards and as the SEO fallback."
          >
            <TextInput
              name="shortBio"
              value={draft.shortBio}
              onChange={(v) => setField("shortBio", v)}
              invalid={!!fieldErrors.shortBio}
            />
          </Field>
        </div>

        <div className="mt-5">
          <Field
            label="Full biography"
            htmlFor="bio"
            error={fieldErrors.bio}
            hint="Write in Markdown — headings, lists, links, bold and blockquotes. Rendered and sanitized on the public site."
          >
            <textarea
              id="bio"
              name="bio"
              value={draft.bio}
              onChange={(e) => setField("bio", e.target.value)}
              rows={10}
              aria-invalid={!!fieldErrors.bio}
              className={inputClass(!!fieldErrors.bio)}
            />
          </Field>
        </div>

        <div className="mt-5 grid gap-6 md:grid-cols-2">
          <Field label="Areas of practice">
            <PracticeAreaChecklist
              options={practiceAreaOptions}
              areaIds={draft.practiceAreaIds}
              onChange={(practiceAreaIds) => setField("practiceAreaIds", practiceAreaIds)}
              error={fieldErrors.practiceAreas}
            />
          </Field>

          <div className="space-y-6">
            <Field label="Bar admissions">
              <ReversibleList
                name="barAdmissions"
                values={draft.barAdmissions}
                onChange={(v) => setField("barAdmissions", v)}
                placeholder="e.g. Nigerian Bar, Lagos (2009)"
              />
            </Field>
            <Field label="Languages">
              <ReversibleList
                name="languages"
                values={draft.languages}
                onChange={(v) => setField("languages", v)}
                placeholder="e.g. English, Igbo"
              />
            </Field>
          </div>
        </div>
      </FormSection>

      {/* Credentials */}
      <FormSection title="Credentials">
        <div className="grid gap-6 md:grid-cols-2">
          <Field label="Education">
            <ReversibleList
              name="education"
              values={draft.education}
              onChange={(v) => setField("education", v)}
              placeholder="e.g. LL.B, University of Lagos"
            />
          </Field>
          <Field label="Qualifications">
            <ReversibleList
              name="qualifications"
              values={draft.qualifications}
              onChange={(v) => setField("qualifications", v)}
              placeholder="e.g. BL, Nigerian Law School"
            />
          </Field>
        </div>
        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <Field label="Professional memberships">
            <ReversibleList
              name="memberships"
              values={draft.memberships}
              onChange={(v) => setField("memberships", v)}
              placeholder="e.g. Nigerian Bar Association"
            />
          </Field>
          <Field label="Publications">
            <ReversibleList
              name="publications"
              values={draft.publications}
              onChange={(v) => setField("publications", v)}
              placeholder="e.g. 'Directors' Duties', Nigerian Company Law Review 2024"
            />
          </Field>
        </div>
      </FormSection>

      {/* Presentation */}
      <FormSection title="Website presentation">
        <div className="grid gap-5 sm:grid-cols-2">
          <MediaPickerField
            label="Profile photograph"
            placement="team-photo"
            selected={photoItem}
            onChange={(item) => (item ? handlePhotoSelect(item) : handlePhotoRemove())}
            allowBrowse={canBrowseMedia}
            allowUpload={canUploadMedia}
            canUseLegacyUrl={!initial?.photoMediaId}
            legacyUrl={draft.photoUrl}
            onLegacyUrlChange={handleLegacyPhotoUrl}
            error={fieldErrors.photoMediaId}
            hint="Public images from the media library; selected images are re-validated before saving."
          />
          <Field label="Photo alt text" htmlFor="photoAlt">
            <TextInput
              name="photoAlt"
              value={draft.photoAlt ?? ""}
              onChange={(v) => setField("photoAlt", v || null)}
              placeholder="e.g. Portrait of Adaeze O. Chukwu"
            />
          </Field>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field label="Display order" htmlFor="order" error={fieldErrors.order}>
            <input
              id="order"
              name="order"
              type="number"
              min={0}
              max={10000}
              value={draft.order}
              onChange={(e) => setField("order", Number.parseInt(e.target.value, 10) || 0)}
              aria-invalid={!!fieldErrors.order}
              className={inputClass(!!fieldErrors.order)}
            />
          </Field>
          <Field label="Email (contact)" htmlFor="email" error={fieldErrors.email}>
            <input
              id="email"
              name="email"
              type="email"
              value={draft.email ?? ""}
              onChange={(e) => setField("email", e.target.value || null)}
              autoComplete="off"
              aria-invalid={!!fieldErrors.email}
              className={inputClass(!!fieldErrors.email)}
            />
          </Field>
        </div>

        <label className="mt-5 flex w-fit items-center gap-3 text-sm text-ink">
          <input
            type="checkbox"
            checked={draft.featured}
            onChange={(e) => setField("featured", e.target.checked)}
            className="h-4 w-4 accent-[var(--color-navy-800,#081840)]"
          />
          Feature on the Our People page
        </label>
      </FormSection>

      {/* SEO */}
      <FormSection title="Search engine optimisation">
        <p className="mt-1 text-sm text-ink-faint">
          Left blank, these fall back to the name and short biography. A canonical
          URL and Open Graph tag are generated automatically.
        </p>
        <div className="mt-4 grid gap-5">
          <Field label="SEO title" htmlFor="seoTitle">
            <TextInput
              name="seoTitle"
              value={draft.seoTitle ?? ""}
              onChange={(v) => setField("seoTitle", v || null)}
              placeholder={`${draft.name || "Full name"} | Sure Path Attorneys`}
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
            <AdminButton type="submit" data-status="DRAFT" variant="secondary" disabled={pending || !(mode === "create" ? canCreate : canEdit)}>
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