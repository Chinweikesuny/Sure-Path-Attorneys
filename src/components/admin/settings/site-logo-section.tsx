"use client";

import { useState } from "react";
import type { MediaPickerItem } from "@/lib/admin/media-picker";
import { AdminMediaPicker } from "@/components/admin/ui/admin-media-picker";
import { AdminButton } from "@/components/admin/ui/admin-button";

type SiteLogoSectionProps = {
  /** The saved logo (resolved from the row's media id), or null for the default. */
  current: MediaPickerItem | null;
  /** SITE_SETTINGS_EDIT gates the Change / Reset controls. */
  canEdit: boolean;
  /** MEDIA_UPLOAD gates the picker's inline upload. */
  allowUpload: boolean;
  error?: string;
};

const DEFAULT_LOGO_SRC = "/logo.png";

/**
 * Site logo editor (Phase 31).
 *
 * A single media-library picker that replaces the bundled /logo.png used in the
 * public header/footer and the Organization structured data. Selections are
 * staged as a hidden field on the surrounding settings form and only persisted
 * (and re-validated server-side) when the administrator saves; nothing here
 * touches the database.
 */
export function SiteLogoSection({ current, canEdit, allowUpload, error }: SiteLogoSectionProps) {
  const [item, setItem] = useState<MediaPickerItem | null>(current);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-faint">
        Choose a public image from the media library to replace the bundled
        logo in the site header, footer and structured data. Leave it unset to
        keep the default logo. Changes apply to the public site when you save.
      </p>

      {error && (
        <p
          role="alert"
          className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-3 py-2 text-xs text-red-800"
        >
          {error}
        </p>
      )}

      <div className="rounded-[var(--radius-blob)] border border-line bg-paper p-4">
        <input type="hidden" name="logoMediaId" value={item?.id ?? ""} />
        <div className="flex items-start gap-4">
          <span className="flex h-20 w-32 shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-blob)] border border-line bg-white p-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item ? item.url : DEFAULT_LOGO_SRC}
              alt={
                item
                  ? (item.alt ?? item.title ?? "Site logo")
                  : "Default site logo"
              }
              className="h-full w-full object-contain"
            />
          </span>

          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-navy-900">
              {item ? "Custom logo" : "Default logo"}
            </p>
            <p className="mt-1 text-sm text-ink-soft">
              {item
                ? item.title ?? "Untitled"
                : "The bundled logo shipped with the site."}
            </p>
            {item && (
              <p className="mt-0.5 text-xs text-ink-faint">
                {item.width && item.height
                  ? `${item.width}×${item.height}px`
                  : "Dimensions unknown"}
              </p>
            )}
          </div>

          {canEdit && (
            <div className="flex shrink-0 flex-col items-end gap-2">
              <AdminButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setPickerOpen(true)}
              >
                {item ? "Change logo" : "Choose logo"}
              </AdminButton>
              {confirmReset ? (
                <span className="flex items-center gap-2">
                  <span className="text-xs text-ink-soft">Restore the default?</span>
                  <AdminButton
                    type="button"
                    size="sm"
                    onClick={() => {
                      setItem(null);
                      setConfirmReset(false);
                    }}
                  >
                    Yes, reset
                  </AdminButton>
                  <AdminButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmReset(false)}
                  >
                    Cancel
                  </AdminButton>
                </span>
              ) : item ? (
                <AdminButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmReset(true)}
                >
                  Reset to default
                </AdminButton>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <AdminMediaPicker
        placement="site-logo"
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={(picked) => {
          setItem(picked);
          setConfirmReset(false);
          setPickerOpen(false);
        }}
        allowUpload={allowUpload}
      />
    </div>
  );
}