"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { MediaKind, MediaVisibility } from "@prisma/client";
import { UPLOADABLE_KINDS, MEDIA_KIND_LABELS, type MediaFormState } from "@/lib/admin/media-form";
import { registerMediaByUrl } from "@/lib/admin/media-actions";
import { Field, inputClass } from "@/components/admin/team/fields";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { cn } from "@/lib/cn";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const MAX_AUDIO_BYTES = 100 * 1024 * 1024;

const IMAGE_KINDS: MediaKind[] = [
  MediaKind.IMAGE,
  MediaKind.TEAM_PHOTO,
  MediaKind.ARTICLE_COVER,
  MediaKind.GENERAL_IMAGE,
];

function maxBytesFor(kind: MediaKind): number {
  if (IMAGE_KINDS.includes(kind)) return MAX_IMAGE_BYTES;
  if (kind === MediaKind.VIDEO) return MAX_VIDEO_BYTES;
  if (kind === MediaKind.AUDIO) return MAX_AUDIO_BYTES;
  return MAX_DOCUMENT_BYTES;
}

const ACCEPT_IMAGE = "image/*";
const ACCEPT_DOCUMENT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.gz,.txt,.csv,.json,.md,.log";
const ACCEPT_VIDEO = ".mp4,.mov,.webm,.mkv,.avi,.mpeg,.mpg";
const ACCEPT_AUDIO = ".mp3,.wav,.ogg,.oga,.flac,.m4a";

function acceptFor(kind: MediaKind): string {
  if (IMAGE_KINDS.includes(kind)) return ACCEPT_IMAGE;
  if (kind === MediaKind.VIDEO) return ACCEPT_VIDEO;
  if (kind === MediaKind.AUDIO) return ACCEPT_AUDIO;
  if (kind === MediaKind.CV) return "application/pdf";
  return ACCEPT_DOCUMENT;
}

export function MediaUploadForm({ uploadAvailable = true }: { uploadAvailable?: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"upload" | "url">(uploadAvailable ? "upload" : "url");
  const [kind, setKind] = useState<MediaKind>(MediaKind.GENERAL_IMAGE);
  const [visibility, setVisibility] = useState<MediaVisibility>(MediaVisibility.PUBLIC);
  const [title, setTitle] = useState("");
  const [alt, setAlt] = useState("");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [maxBytes, setMaxBytes] = useState<number>(MAX_IMAGE_BYTES);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const isCv = kind === MediaKind.CV;

  function handleKindChange(next: MediaKind) {
    setKind(next);
    if (next === MediaKind.CV) setVisibility(MediaVisibility.PRIVATE);
    setMaxBytes(maxBytesFor(next));
  }

  function handleFile(next: File | null) {
    setFile(next);
    if (next) setMaxBytes(maxBytesFor(kind));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!file) {
      setError("Choose a file to upload.");
      return;
    }
    if (file.size > maxBytes) {
      setError(isCv ? "Documents are capped at 15 MB." : "File exceeds the size limit for its category.");
      return;
    }

    setUploading(true);
    try {
      const body = new FormData();
      body.set("file", file);
      body.set("kind", kind);
      body.set("visibility", visibility);
      if (title) body.set("title", title);
      if (alt) body.set("alt", alt);
      if (description) body.set("description", description);

      const res = await fetch("/api/admin/media", { method: "POST", body });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok) {
        setError(data.error ? humanizeError(data.error) : "Upload failed. Please try again.");
        return;
      }
      router.push(`/admin/media/${data.id}?created=1`);
    } catch {
      setError("Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  const [urlState, urlAction, urlPending] = useActionState<MediaFormState, FormData>(
    async (prev, formData) => {
      const result = await registerMediaByUrl(prev, formData);
      if (result.ok && result.id) router.push(`/admin/media/${result.id}?created=1`);
      return result;
    },
    {},
  );

  return (
    <div className="space-y-5">
      {!uploadAvailable && (
        <div className="rounded-[var(--radius-blob)] border border-amber-500/30 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          File upload is temporarily unavailable until object storage (Cloudflare R2/S3) is configured. You can still add media by pasting a direct file URL below.
        </div>
      )}

      <div className="flex gap-2">
        <button type="button" onClick={() => setMode("upload")} className={cn("rounded-[var(--radius-blob)] border px-3 py-1.5 text-sm", mode === "upload" ? "border-navy-800 bg-navy-800 text-paper" : "border-line bg-paper text-ink-soft")}>
          Upload file
        </button>
        <button type="button" onClick={() => setMode("url")} className={cn("rounded-[var(--radius-blob)] border px-3 py-1.5 text-sm", mode === "url" ? "border-navy-800 bg-navy-800 text-paper" : "border-line bg-paper text-ink-soft")}>
          Add by URL
        </button>
      </div>

      {mode === "upload" ? (
        <form onSubmit={onSubmit} className="space-y-5">
          {!uploadAvailable && <p className="text-sm text-ink-faint">Upload is disabled on this environment right now. Use &quot;Add by URL&quot;.</p>}
          <Field label="File" htmlFor="file" error={error ?? undefined} hint="Images up to 5 MB, documents up to 15 MB, video up to 200 MB, audio up to 100 MB.">
            <input id="file" name="file" type="file" accept={acceptFor(kind)} onChange={(e) => handleFile(e.target.files?.[0] ?? null)} className="block w-full text-sm text-ink file:mr-4 file:rounded-[var(--radius-blob)] file:border-0 file:bg-navy-800 file:px-4 file:py-2 file:text-sm file:font-medium file:text-paper hover:file:bg-navy-700" />
          </Field>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Category">
              <select name="kind" value={kind} onChange={(e) => handleKindChange(e.target.value as MediaKind)} className={inputClass()}>
                {UPLOADABLE_KINDS.map((k) => (<option key={k} value={k}>{MEDIA_KIND_LABELS[k]}</option>))}
              </select>
            </Field>
            <Field label="Access" htmlFor="visibility" hint={isCv ? "CVs are always private and require a signed URL to view." : undefined}>
              <select id="visibility" name="visibility" value={visibility} onChange={(e) => setVisibility(e.target.value as MediaVisibility)} disabled={isCv} className={inputClass()}>
                <option value={MediaVisibility.PUBLIC}>Public</option>
                <option value={MediaVisibility.PRIVATE}>Private</option>
              </select>
            </Field>
          </div>

          <Field label="Title" htmlFor="title" hint="Defaults to the file name.">
            <input id="title" name="title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass()} autoComplete="off" />
          </Field>
          {!isCv && (
            <Field label="Alternative text" htmlFor="alt" hint="Describes the image for screen readers and SEO.">
              <input id="alt" name="alt" type="text" value={alt} onChange={(e) => setAlt(e.target.value)} className={inputClass()} autoComplete="off" />
            </Field>
          )}
          <Field label="Description" htmlFor="description">
            <textarea id="description" name="description" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={inputClass()} />
          </Field>

          <div className="flex items-center justify-end gap-3">
            <AdminButton type="button" variant="secondary" href="/admin/media">Cancel</AdminButton>
            <AdminButton type="submit" disabled={uploading || !uploadAvailable}>{uploading ? "Uploading…" : "Upload asset"}</AdminButton>
          </div>
        </form>
      ) : (
        <form action={urlAction} className="space-y-5">
          <Field label="File URL" htmlFor="url" error={urlState.error} hint="Paste a direct https:// link to an image, PDF, video or audio file (e.g. Google Drive direct link, CDN, or your site URL).">
            <input id="url" name="url" type="url" required placeholder="https://..." className={inputClass()} autoComplete="off" />
          </Field>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Category">
              <select name="kind" value={kind} onChange={(e) => handleKindChange(e.target.value as MediaKind)} className={inputClass()}>
                {UPLOADABLE_KINDS.map((k) => (<option key={k} value={k}>{MEDIA_KIND_LABELS[k]}</option>))}
              </select>
            </Field>
            <Field label="Access" htmlFor="url-visibility" hint={isCv ? "CVs must remain private." : undefined}>
              <select id="url-visibility" name="visibility" value={visibility} onChange={(e) => setVisibility(e.target.value as MediaVisibility)} disabled={isCv} className={inputClass()}>
                <option value={MediaVisibility.PUBLIC}>Public</option>
                <option value={MediaVisibility.PRIVATE}>Private</option>
              </select>
            </Field>
          </div>
          <Field label="Title" htmlFor="url-title" hint="Defaults to the file name from the URL.">
            <input id="url-title" name="title" type="text" value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass()} autoComplete="off" />
          </Field>
          {!isCv && (
            <Field label="Alternative text" htmlFor="url-alt" hint="Describes the image for screen readers and SEO.">
              <input id="url-alt" name="alt" type="text" value={alt} onChange={(e) => setAlt(e.target.value)} className={inputClass()} autoComplete="off" />
            </Field>
          )}
          <Field label="Description" htmlFor="url-description">
            <textarea id="url-description" name="description" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className={inputClass()} />
          </Field>
          <div className="flex items-center justify-end gap-3">
            <AdminButton type="button" variant="secondary" href="/admin/media">Cancel</AdminButton>
            <AdminButton type="submit" disabled={urlPending}>{urlPending ? "Saving…" : "Add media URL"}</AdminButton>
          </div>
        </form>
      )}
    </div>
  );
}

function humanizeError(code: string): string {
  const messages: Record<string, string> = {
    FORBIDDEN: "You are not authorised to upload media.",
    INVALID_BODY: "The request was malformed.",
    MISSING_FILE: "Choose a file to upload.",
    UNSUPPORTED_FILE: "That file type is not supported.",
    MIME_MISMATCH: "The file type could not be verified.",
    EXTENSION_MISMATCH: "The file type doesn't match its file name.",
    SIZE_EXCEEDED: "The file is too large to upload.",
    UNSUPPORTED_CATEGORY: "This media category does not accept uploads.",
    CV_MUST_BE_PRIVATE: "CVs must be stored privately.",
    STORAGE_UPLOAD_FAILED: "The file could not be stored. Please try again.",
    INVALID_KEY: "The file could not be stored safely.",
    STORAGE_NOT_CONFIGURED: "Object storage is not configured for this environment.",
    STATIC_STORAGE_READ_ONLY: "Uploads are disabled until S3/R2 storage is configured. Existing static media is still served.",
  };
  return messages[code] ?? "Upload failed. Please try again.";
}
