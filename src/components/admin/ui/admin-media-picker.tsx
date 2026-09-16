"use client";

import { useEffect, useRef, useState } from "react";
import type { MediaVisibility } from "@prisma/client";
import type { MediaPickerItem } from "@/lib/admin/media-picker";
import {
  MEDIA_PLACEMENTS,
  placementLabel,
  placementUploadTarget,
  type PlacementKind,
} from "@/lib/admin/media-placement";
import { AdminDialog } from "@/components/admin/ui/admin-dialog";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminEmptyState } from "@/components/admin/ui/admin-empty-state";

type PickerResponse = {
  items: MediaPickerItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type AdminMediaPickerProps = {
  placement: PlacementKind;
  open: boolean;
  onClose: () => void;
  onSelect: (item: MediaPickerItem) => void;
  /** Inline upload availability, gated by MEDIA_UPLOAD. */
  allowUpload: boolean;
  /** Upload visibility override (e.g. premium reports upload PRIVATE PDFs). */
  uploadVisibility?: MediaVisibility;
};

const PAGE_SIZE = 24;

/** State-less fetch of one picker page; callers own state wiring. */
async function fetchPage(
  placement: PlacementKind,
  pageNo: number,
  q: string,
): Promise<{ ok: true; data: PickerResponse } | { ok: false; message: string }> {
  const params = new URLSearchParams();
  params.set("placement", placement);
  params.set("page", String(pageNo));
  const trimmed = q.trim();
  if (trimmed) params.set("q", trimmed);

  try {
    const res = await fetch(`/api/admin/media?${params}`);
    if (!res.ok) {
      return {
        ok: false,
        message:
          res.status === 403
            ? "You don't have permission to browse the media library."
            : "Could not load the media library.",
      };
    }
    const data = (await res.json()) as PickerResponse;
    return { ok: true, data };
  } catch {
    return { ok: false, message: "Could not load the media library. Please try again." };
  }
}

/**
 * Media Picker dialog. Reads library assets through GET /api/admin/media
 * (server-authorised by placement, visibility and MIME driven by the placement
 * rule), supports search and bounded pagination, and lets an authorised
 * administrator upload a new asset inline. Selection is confirmed explicitly;
 * the chosen item is handed to the parent form, which is responsible for
 * writing the hidden inputs the server actions read.
 *
 * State changes from the auto-loading effects happen only after the awaited
 * fetch resolves (house pattern, see media-preview); handlers may flip the
 * loading/error flags synchronously.
 */
export function AdminMediaPicker({
  placement,
  open,
  onClose,
  onSelect,
  allowUpload,
  uploadVisibility,
}: AdminMediaPickerProps) {
  const [items, setItems] = useState<MediaPickerItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const requestSeq = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function applyResult(
    result: { ok: true; data: PickerResponse } | { ok: false; message: string },
  ) {
    if (result.ok) {
      const { data } = result;
      setItems(data.items);
      setTotal(data.total);
      setPage(data.page);
      setSelectedId((prev) =>
        prev && data.items.some((item) => item.id === prev) ? prev : null,
      );
      setError(null);
    } else {
      setItems([]);
      setTotal(0);
      setSelectedId(null);
      setError(result.message);
    }
  }

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const seq = ++requestSeq.current;
    async function run() {
      const result = await fetchPage(placement, 1, query);
      if (cancelled || seq !== requestSeq.current) return;
      applyResult(result);
      setLoading(false);
    }
    void run();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, placement]);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => {
      const seq = ++requestSeq.current;
      async function run() {
        const result = await fetchPage(placement, 1, query);
        if (seq !== requestSeq.current) return;
        applyResult(result);
        setLoading(false);
      }
      void run();
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  function go(pageNo: number) {
    setLoading(true);
    setError(null);
    const seq = ++requestSeq.current;
    async function run() {
      const result = await fetchPage(placement, pageNo, query);
      if (seq !== requestSeq.current) return;
      applyResult(result);
      setLoading(false);
    }
    void run();
  }

  function confirmSelection() {
    const item = items.find((candidate) => candidate.id === selectedId);
    if (!item) return;
    onSelect(item);
    onClose();
  }

  async function handleUpload(file: File | null) {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", file);
      const target = placementUploadTarget(placement);
      body.set("kind", target.kind);
      body.set("visibility", uploadVisibility ?? target.visibility);
      body.set("title", file.name.replace(/\.[^.]+$/, ""));
      const res = await fetch("/api/admin/media", { method: "POST", body });
      const data = (await res.json()) as { id?: string; error?: string };
      if (!res.ok || !data.id) {
        setError(humanizeUploadError(data.error));
        return;
      }
      setQuery("");
      setSelectedId(data.id);
      const seq = ++requestSeq.current;
      async function run() {
        const result = await fetchPage(placement, 1, "");
        if (seq !== requestSeq.current) return;
        applyResult(result);
        setLoading(false);
      }
      await run();
    } catch {
      setError("Upload failed. Please try again.");
    } finally {
      setUploading(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const isPdf = Boolean(MEDIA_PLACEMENTS[placement].requirePdf);
  const noun = isPdf ? "PDFs" : "images";
  const uploadAccept = isPdf ? "application/pdf" : "image/*";

  return (
    <AdminDialog
      open={open}
      onClose={onClose}
      title={`Choose ${placementLabel(placement)}`}
      description={
        allowUpload
          ? `Pick from ${noun} in the media library, or upload a new one here.`
          : `Pick from ${noun} in the media library.`
      }
      footer={
        <>
          <AdminButton type="button" variant="secondary" onClick={onClose}>
            Cancel
          </AdminButton>
          <AdminButton type="button" onClick={confirmSelection} disabled={!selectedId || loading}>
            Choose selected
          </AdminButton>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search media library…"
            aria-label="Search media library"
            className="w-full rounded-[var(--radius-blob)] border border-line bg-paper px-3.5 py-2 text-sm text-ink outline-none placeholder:text-ink-faint transition-colors focus:border-gold-500"
          />
          <span className="whitespace-nowrap text-xs text-ink-faint">
            {total} result{total === 1 ? "" : "s"}
          </span>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => go(1)}
              className="text-xs font-medium underline underline-offset-2"
            >
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <p className="py-10 text-center text-sm text-ink-faint" aria-live="polite">
            Loading media…
          </p>
        ) : items.length === 0 ? (
          <AdminEmptyState
            title={`No eligible ${isPdf ? "PDFs" : "images"}`}
            description={
              allowUpload
                ? "Try a different search term, or upload a new one here."
                : "Try a different search term."
            }
          />
        ) : (
          <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4" aria-label="Media choices">
            {items.map((item) => {
              const active = item.id === selectedId;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(item.id)}
                    aria-pressed={active}
                    aria-label={item.title ?? item.originalFilename ?? "Choose this image"}
                    className={
                      "group w-full overflow-hidden rounded-[var(--radius-blob)] border bg-paper text-left transition-colors " +
                      (active
                        ? "border-navy-800 ring-2 ring-navy-800/30"
                        : "border-line hover:border-navy-800/50")
                    }
                  >
                    <span className="relative block aspect-[4/3] w-full overflow-hidden bg-sand">
                      {item.mimeType?.toLowerCase().startsWith("image/") ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={item.url}
                          alt={item.alt ?? item.title ?? "Media choice"}
                          loading="lazy"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center bg-navy-800 text-paper/80">
                          <span className="px-3 text-center text-[0.6875rem] uppercase tracking-[0.14em]">
                            PDF
                          </span>
                        </span>
                      )}
                    </span>
                    <span className="block truncate px-2 py-1.5 text-xs text-ink">
                      {item.title ?? item.originalFilename ?? "Untitled"}
                    </span>
                    <span className="block truncate px-2 pb-2 text-[0.6875rem] text-ink-faint">
                      {item.kind.toLowerCase().replace(/_/g, " ")}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="flex items-center justify-between">
          <AdminButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => go(page - 1)}
          >
            Previous
          </AdminButton>
          <span className="text-xs text-ink-faint">
            Page {page} of {totalPages}
          </span>
          <AdminButton
            type="button"
            variant="secondary"
            size="sm"
            disabled={page >= totalPages || items.length < PAGE_SIZE || loading}
            onClick={() => go(page + 1)}
          >
            Next
          </AdminButton>
        </div>

        {allowUpload && (
          <div className="flex items-center gap-3 rounded-[var(--radius-blob)] border border-dashed border-line bg-sand px-4 py-3">
            <input
              ref={fileInputRef}
              type="file"
              accept={uploadAccept}
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                if (file) void handleUpload(file);
              }}
              className="block w-full text-xs text-ink file:mr-3 file:rounded-[var(--radius-blob)] file:border-0 file:bg-navy-800 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-paper hover:file:bg-navy-700"
            />
            <span className="whitespace-nowrap text-xs text-ink-faint">
              {uploading ? "Uploading…" : "Upload here"}
            </span>
          </div>
        )}
      </div>
    </AdminDialog>
  );
}

function humanizeUploadError(code: string | undefined): string {
  const messages: Record<string, string> = {
    FORBIDDEN: "You don't have permission to upload media.",
    MISSING_FILE: "Choose a file to upload.",
    UNSUPPORTED_FILE: "That file type is not supported.",
    MIME_MISMATCH: "The file type could not be verified.",
    EXTENSION_MISMATCH: "The file type doesn't match its file name.",
    SIZE_EXCEEDED: "The file is too large to upload.",
    UNSUPPORTED_CATEGORY: "This media category does not accept uploads.",
    STORAGE_UPLOAD_FAILED: "The file could not be stored. Please try again.",
    PUBLIC_URL_NOT_CONFIGURED: "Public storage is not configured.",
  };
  return messages[code ?? ""] ?? "Upload failed. Please try again.";
}