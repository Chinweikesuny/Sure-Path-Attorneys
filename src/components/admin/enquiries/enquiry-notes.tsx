"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { EnquiryNoteItem } from "@/lib/admin/enquiries";
import { addEnquiryNote } from "@/lib/admin/enquiries-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";

type EnquiryNotesProps = {
  enquiryId: string;
  notes: EnquiryNoteItem[];
  /** When false, the add-note form is hidden (view-only reader). */
  canAdd?: boolean;
};

function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export function EnquiryNotes({ enquiryId, notes, canAdd = true }: EnquiryNotesProps) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!body.trim()) return;
    setError(null);
    startTransition(async () => {
      const result = await addEnquiryNote(enquiryId, body);
      if (result.ok) {
        setBody("");
        router.refresh();
      } else {
        setError(result.error ?? "Could not save the note.");
      }
    });
  }

  return (
    <div>
      {canAdd && (
        <form
          onSubmit={handleSubmit}
          className="flex flex-col gap-3 rounded-[var(--radius-blob)] border border-line bg-sand/50 p-4"
        >
          <label htmlFor="enquiry-note" className="text-xs font-medium uppercase tracking-[var(--tracking-overline)] text-ink-soft">
            Add an internal note
          </label>
          <textarea
            id="enquiry-note"
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={4000}
            placeholder="Visible only to administrators…"
            className="w-full rounded-[var(--radius-blob)] border border-line bg-paper px-3.5 py-2.5 text-sm text-ink outline-none placeholder:text-ink-faint focus:border-gold-500"
          />
          {error && (
            <p role="alert" className="text-xs text-red-700">
              {error}
            </p>
          )}
          <div>
            <AdminButton size="sm" type="submit" disabled={pending || !body.trim()}>
              {pending ? "Adding…" : "Add note"}
            </AdminButton>
          </div>
        </form>
      )}

      {notes.length > 0 ? (
        <ul className="mt-4 space-y-3">
          {notes.map((note) => (
            <li key={note.id} className="rounded-[var(--radius-blob)] border border-line p-4">
              <p className="whitespace-pre-line text-sm text-ink">{note.body}</p>
              <p className="mt-2 text-xs text-ink-faint">
                {note.author.name} · {formatDate(note.createdAt)}
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-ink-faint">No internal notes yet.</p>
      )}
    </div>
  );
}