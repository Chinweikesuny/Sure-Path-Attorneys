"use client";

import { useState } from "react";
import type { MediaPickerItem } from "@/lib/admin/media-picker";
import type { MediaVisibility } from "@prisma/client";
import {
  MEDIA_PLACEMENTS,
  placementLabel,
  type PlacementKind,
} from "@/lib/admin/media-placement";
import { AdminMediaPicker } from "@/components/admin/ui/admin-media-picker";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { inputClass } from "@/components/admin/team/fields";

export type MediaPickerFieldProps = {
  label: string;
  placement: PlacementKind;
  /** Current selection (resolved from the draft's media id, if any). */
  selected: MediaPickerItem | null;
  /** Called with the chosen item, or null when the user removes the selection. */
  onChange: (item: MediaPickerItem | null) => void;
  /** MEDIA_VIEW gates opening the picker; MEDIA_UPLOAD gates inline upload. */
  allowBrowse: boolean;
  allowUpload: boolean;
  /** Upload visibility for the inline upload (defaults to the placement rule). */
  uploadVisibility?: MediaVisibility;
  /**
   * Show the collapsible "legacy image URL" editor. Only relevant when there is
   * no selected media (the raw-URL migration path for legacy rows).
   */
  canUseLegacyUrl?: boolean;
  legacyUrl?: string | null;
  onLegacyUrlChange?: (value: string | null) => void;
  error?: string;
  hint?: string;
};

/**
 * Form-field wrapper for the Media Picker. Renders the current selection with
 * preview and Change/Remove actions, opens the picker dialog, and optionally
 * exposes a collapsible legacy image-URL input. The parent editor is
 * responsible for translating the resulting selection into the hidden inputs
 * (`coverMediaId`/`coverImageMode` or `photoMediaId`/`photoImageMode`) that
 * the server actions read.
 */
export function MediaPickerField({
  label,
  placement,
  selected,
  onChange,
  allowBrowse,
  allowUpload,
  uploadVisibility,
  canUseLegacyUrl = false,
  legacyUrl,
  onLegacyUrlChange,
  error,
  hint,
}: MediaPickerFieldProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const noun = MEDIA_PLACEMENTS[placement].requirePdf ? "PDFs" : "images";

  return (
    <div>
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-[var(--tracking-overline)] text-ink-soft">
        {label}
      </span>

      {selected ? (
        <div className="flex items-center gap-4 rounded-[var(--radius-blob)] border border-line bg-paper p-3">
          <span className="relative block h-16 w-24 shrink-0 overflow-hidden rounded-[var(--radius-blob)] bg-sand">
                {selected.mimeType?.toLowerCase().startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selected.url}
                    alt={selected.alt ?? selected.title ?? label}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center bg-navy-800 text-[0.625rem] uppercase tracking-[0.14em] text-paper/80">
                    PDF
                  </span>
                )}
              </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm text-ink">{selected.title ?? "Untitled"}</p>
            <p className="text-xs text-ink-faint">
              {selected.kind.toLowerCase().replace(/_/g, " ")}
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <AdminButton type="button" variant="secondary" size="sm" onClick={() => setPickerOpen(true)}>
              Change
            </AdminButton>
            <AdminButton
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onChange(null)}
            >
              Remove
            </AdminButton>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            disabled={!allowBrowse}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-blob)] border border-dashed border-line bg-paper/60 px-4 py-8 text-center transition-colors hover:border-navy-800/50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <span aria-hidden="true" className="text-ink-faint">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <path d="M4 5h7v14H4zM13 5h7v14h-7zM4 9h7M4 13h7" strokeLinecap="round" />
              </svg>
            </span>
            <span className="text-sm font-medium text-navy-800">
              Choose {placementLabel(placement)}
            </span>
            <span className="text-xs text-ink-faint">
              {allowBrowse ? `Pick from ${noun} in the media library` : "You don't have permission to browse the media library"}
            </span>
          </button>

          {canUseLegacyUrl && onLegacyUrlChange && (
            <details className="group rounded-[var(--radius-blob)] border border-line bg-paper/60">
              <summary className="cursor-pointer select-none px-4 py-2.5 text-xs font-medium text-ink-soft transition-colors hover:text-navy-800">
                Use a legacy URL instead
              </summary>
              <div className="border-t border-line px-4 py-3">
                <input
                  type="url"
                  value={legacyUrl ?? ""}
                  onChange={(e) => onLegacyUrlChange(e.target.value || null)}
                  placeholder="https://assets.surepath.ng/reports/cover.jpg"
                  className={inputClass(Boolean(error))}
                  aria-label="Legacy asset URL"
                />
                <p className="mt-1.5 text-xs text-ink-faint">
                  For existing legacy URLs that have no media-library entry. Left
                  blank, no asset is used.
                </p>
              </div>
            </details>
          )}
        </div>
      )}

      {error ? (
        <p role="alert" className="mt-1.5 text-xs text-red-700">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-ink-faint">{hint}</p>
      )}

      <AdminMediaPicker
        placement={placement}
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(item) => onChange(item)}
        allowUpload={allowUpload}
        uploadVisibility={uploadVisibility}
      />
    </div>
  );
}