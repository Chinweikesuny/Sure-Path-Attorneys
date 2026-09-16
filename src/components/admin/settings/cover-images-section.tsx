"use client";

import { useState } from "react";
import type { HeroPosition } from "@/lib/home/hero-positions";
import type { MediaPickerItem } from "@/lib/admin/media-picker";
import { AdminMediaPicker } from "@/components/admin/ui/admin-media-picker";
import { AdminButton } from "@/components/admin/ui/admin-button";

export type CoverSlot = {
  position: HeroPosition;
  eyebrow: string;
  defaultImageUrl: string;
  defaultAlt: string;
  /** The saved override, if any (resolved from the row's media id). */
  current: MediaPickerItem | null;
  /** ISO timestamp of the last saved change for this position. */
  changedAt: string | null;
};

type CoverImagesSectionProps = {
  slots?: CoverSlot[];
  /** SITE_SETTINGS_EDIT gates the Change / Reset controls. */
  canEdit: boolean;
  /** MEDIA_UPLOAD gates the picker's inline upload. */
  allowUpload: boolean;
  error?: string;
};

const MIN_RECOMMENDED_WIDTH = 1600;

/**
 * Homepage hero cover images (Phase 29).
 *
 * One card per hero position. Each shows the current effective image — the
 * media-library override when one is saved, otherwise the bundled default —
 * with Change/Reset controls. Selections are staged as hidden fields on the
 * surrounding settings form and only persisted (and re-validated server-side)
 * when the administrator saves; nothing here touches the database.
 */
export function CoverImagesSection({
  slots = [],
  canEdit,
  allowUpload,
  error,
}: CoverImagesSectionProps) {
  const [draft, setDraft] = useState<Record<HeroPosition, MediaPickerItem | null>>(() =>
    Object.fromEntries(slots.map((slot) => [slot.position, slot.current])) as Record<HeroPosition, MediaPickerItem | null>,
  );
  const [pickerPosition, setPickerPosition] = useState<HeroPosition | null>(null);
  const [confirmReset, setConfirmReset] = useState<HeroPosition | null>(null);

  function setSlot(position: HeroPosition, item: MediaPickerItem | null) {
    setDraft((prev) => ({ ...prev, [position]: item }));
    setConfirmReset(null);
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-ink-faint">
        Leave a position on its default image to keep the bundled hero photograph.
        Choose a wide, high-resolution public image from the media library to
        replace that slide&apos;s cover. Changes apply to the public site when you
        save.
      </p>

      {error && (
        <p
          role="alert"
          className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-3 py-2 text-xs text-red-800"
        >
          {error}
        </p>
      )}

      {slots.map((slot) => {
        const item = draft[slot.position];
        return (
          <div
            key={slot.position}
            className="rounded-[var(--radius-blob)] border border-line bg-paper p-4"
          >
            <input
              type="hidden"
              name={`heroImage-${slot.position}`}
              value={item?.id ?? ""}
            />
            <div className="flex items-start gap-4">
              <span className="relative block h-24 w-40 shrink-0 overflow-hidden rounded-[var(--radius-blob)] bg-sand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={item ? item.url : slot.defaultImageUrl}
                  alt={
                    item
                      ? (item.alt ?? item.title ?? slot.defaultAlt)
                      : slot.defaultAlt
                  }
                  className="h-full w-full object-cover"
                />
              </span>

              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-navy-900">{slot.eyebrow}</p>
                {item ? (
                  <p className="mt-1 text-sm text-ink-soft">
                    Custom image — {item.title ?? "Untitled"}
                  </p>
                ) : (
                  <p className="mt-1 text-sm text-ink-soft">Default image</p>
                )}
                <p className="mt-0.5 text-xs text-ink-faint">
                  {item
                    ? `Changed ${formatChangedAt(slot.changedAt)}`
                    : "Shown on the homepage when no override is set."}
                </p>
                {item && <DimensionWarning item={item} />}
              </div>

              {canEdit && (
                <div className="flex shrink-0 flex-col items-end gap-2">
                  <AdminButton
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setPickerPosition(slot.position)}
                  >
                    {item ? "Change image" : "Choose image"}
                  </AdminButton>
                  {confirmReset === slot.position ? (
                    <span className="flex items-center gap-2">
                      <span className="text-xs text-ink-soft">Restore the default?</span>
                      <AdminButton
                        type="button"
                        size="sm"
                        onClick={() => setSlot(slot.position, null)}
                      >
                        Yes, reset
                      </AdminButton>
                      <AdminButton
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmReset(null)}
                      >
                        Cancel
                      </AdminButton>
                    </span>
                  ) : item ? (
                    <AdminButton
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfirmReset(slot.position)}
                    >
                      Reset to default
                    </AdminButton>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        );
      })}

      <AdminMediaPicker
        placement="hero-image"
        open={pickerPosition !== null}
        onClose={() => setPickerPosition(null)}
        onSelect={(item) => {
          if (pickerPosition) setSlot(pickerPosition, item);
          setPickerPosition(null);
        }}
        allowUpload={allowUpload}
      />
    </div>
  );
}

function formatChangedAt(iso: string | null): string {
  if (!iso) return "pending save";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "recently";
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

function DimensionWarning({ item }: { item: MediaPickerItem }) {
  const { width, height } = item;
  if (!width || !height) return null;

  const problems: string[] = [];
  if (width < MIN_RECOMMENDED_WIDTH) {
    problems.push(
      `${width}×${height} is low resolution — this image may look soft on large screens.`,
    );
  }
  if (height >= width) {
    problems.push("Portrait image — the hero is a wide, full-screen band; landscape works best.");
  }
  if (problems.length === 0) return null;

  return (
    <p role="status" className="mt-1.5 text-xs text-amber-700">
      {problems.join(" ")}
    </p>
  );
}