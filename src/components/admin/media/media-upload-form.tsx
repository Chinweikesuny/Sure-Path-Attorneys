"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MediaKind, MediaVisibility } from "@prisma/client";
import { UPLOADABLE_KINDS, MEDIA_KIND_LABELS } from "@/lib/admin/media-form";
import { Field, inputClass } from "@/components/admin/team/fields";
import { AdminButton } from "@/components/admin/ui/admin-button";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;

export function MediaUploadForm() {
  const router = useRouter();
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
  }

  function handleFile(next: File | null) {
    if (!next) {
      setFile(null);
      return;
    }
    const isImage = next.type.startsWith("image/");
    setMaxBytes(isImage ? MAX_IMAGE_BYTES : MAX_DOCUMENT_BYTES);
    setFile(next);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!file) {
      setError("Choose a file to upload.");
      return;
    }
    if (file.size > maxBytes) {
      setError(isCv ? "Document exceeds 15 MB limit." : "File exceeds the size limit.");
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

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <Field label="File" htmlFor="file" error={error ?? undefined}>
        <input
          id="file"
          name="file"
          type="file"
          accept={isCv ? "application/pdf" : "image/jpeg,image/png,image/webp,application/pdf"}
          onChange={(e) => handleFile(e.target.files?.[0] ?? null)}
          className="block w-full text-sm text-ink file:mr-4 file:rounded-[var(--radius-blob)] file:border-0 file:bg-navy-800 file:px-4 file:py-2 file:text-sm file:font-medium file:text-paper hover:file:bg-navy-700"
        />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Category">
          <select
            name="kind"
            value={kind}
            onChange={(e) => handleKindChange(e.target.value as MediaKind)}
            className={inputClass()}
          >
            {UPLOADABLE_KINDS.map((k) => (
              <option key={k} value={k}>
                {MEDIA_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </Field>

        <Field
          label="Access"
          htmlFor="visibility"
          hint={isCv ? "CVs are always private and require a signed URL to view." : undefined}
        >
          <select
            id="visibility"
            name="visibility"
            value={visibility}
            onChange={(e) => setVisibility(e.target.value as MediaVisibility)}
            disabled={isCv}
            className={inputClass()}
          >
            <option value={MediaVisibility.PUBLIC}>Public</option>
            <option value={MediaVisibility.PRIVATE}>Private</option>
          </select>
        </Field>
      </div>

      <Field label="Title" htmlFor="title" hint="Defaults to the file name.">
        <input
          id="title"
          name="title"
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className={inputClass()}
          autoComplete="off"
        />
      </Field>

      {!isCv && (
        <Field label="Alternative text" htmlFor="alt" hint="Describes the image for screen readers and SEO.">
          <input
            id="alt"
            name="alt"
            type="text"
            value={alt}
            onChange={(e) => setAlt(e.target.value)}
            className={inputClass()}
            autoComplete="off"
          />
        </Field>
      )}

      <Field label="Description" htmlFor="description">
        <textarea
          id="description"
          name="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className={inputClass()}
        />
      </Field>

      <div className="flex items-center justify-end gap-3">
        <AdminButton type="button" variant="secondary" href="/admin/media">
          Cancel
        </AdminButton>
        <AdminButton type="submit" disabled={uploading}>
          {uploading ? "Uploading…" : "Upload asset"}
        </AdminButton>
      </div>
    </form>
  );
}

function humanizeError(code: string): string {
  const messages: Record<string, string> = {
    FORBIDDEN: "You are not authorised to upload media.",
    INVALID_BODY: "The request was malformed.",
    MISSING_FILE: "Choose a file to upload.",
    UNSUPPORTED_FILE: "That file type is not supported.",
    MIME_MISMATCH: "The file type could not be verified.",
    CV_MUST_BE_PRIVATE: "CVs must be stored privately.",
    STORAGE_UPLOAD_FAILED: "The file could not be stored. Please try again.",
    INVALID_KEY: "The file could not be stored safely.",
  };
  return messages[code] ?? "Upload failed. Please try again.";
}