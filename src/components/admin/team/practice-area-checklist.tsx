"use client";

import type { PracticeAreaOption } from "@/lib/admin/team-form";

/**
 * Practice-area assignment checklist. `areaIds` is the live selection owned by
 * the parent form; the hidden inputs carry the actual submitted values. Only
 * existing practice-area records are offered (fetched server-side), so no
 * duplicate/new records can ever be introduced from here.
 */
export function PracticeAreaChecklist({
  options,
  areaIds,
  onChange,
  error,
}: {
  options: PracticeAreaOption[];
  areaIds: string[];
  onChange: (areaIds: string[]) => void;
  error?: string;
}) {
  function toggle(id: string) {
    onChange(
      areaIds.includes(id)
        ? areaIds.filter((areaId) => areaId !== id)
        : [...areaIds, id],
    );
  }

  return (
    <div>
      <fieldset>
        <legend className="mb-1.5 block text-xs font-medium uppercase tracking-[var(--tracking-overline)] text-ink-soft">
          Areas of practice
        </legend>
        {options.length === 0 ? (
          <p className="text-sm text-ink-faint">
            No practice areas have been created yet. You can leave this unset for now.
          </p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {options.map((area) => {
              const checked = areaIds.includes(area.id);
              return (
                <li key={area.id}>
                  <label
                    onClick={() => toggle(area.id)}
                    className="flex cursor-pointer select-none items-center gap-3 rounded-[var(--radius-blob)] border px-3.5 py-2.5 text-sm transition-colors"
                    style={{
                      borderColor: checked ? "var(--color-gold-500, #A88038)" : "var(--color-line, rgba(8,24,64,0.12))",
                    }}
                  >
                    <input
                      type="checkbox"
                      name="practiceAreaIds"
                      value={area.id}
                      checked={checked}
                      onChange={() => toggle(area.id)}
                      aria-label={`Assign ${area.name}`}
                      className="h-4 w-4 accent-[var(--color-navy-800,#081840)]"
                    />
                    <span className="text-ink">{area.name}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {error && (
          <p role="alert" className="mt-1.5 text-xs text-red-700">
            {error}
          </p>
        )}
      </fieldset>
    </div>
  );
}