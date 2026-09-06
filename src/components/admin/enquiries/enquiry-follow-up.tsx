"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setEnquiryFollowUp, setEnquiryLastContacted } from "@/lib/admin/enquiries-actions";
import { followUpOutcome, type FollowUpOutcome } from "@/lib/admin/analytics-helpers";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminBadge } from "@/components/admin/ui/admin-badge";

type EnquiryFollowUpProps = {
  enquiryId: string;
  followUpAt: Date | null;
  lastContactedAt: Date | null;
};

const OUTCOME_LABEL: Record<FollowUpOutcome, { label: string; tone: "warning" | "danger" | "gold" | "neutral" }> = {
  overdue: { label: "Overdue", tone: "danger" },
  "due-today": { label: "Due today", tone: "warning" },
  scheduled: { label: "Scheduled", tone: "gold" },
  none: { label: "No follow-up", tone: "neutral" },
};

function toDateInputValue(value: Date | null): string {
  return value ? value.toISOString().slice(0, 10) : "";
}

function formatTimestamp(value: Date | null): string {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

export function EnquiryFollowUp({ enquiryId, followUpAt, lastContactedAt }: EnquiryFollowUpProps) {
  const router = useRouter();
  const [date, setDate] = useState<string>(toDateInputValue(followUpAt));
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);

  const outcome = followUpOutcome(date ? new Date(`${date}T12:00:00Z`) : followUpAt);
  const outcomeMeta = OUTCOME_LABEL[outcome];

  function run(action: () => Promise<{ ok?: boolean; error?: string }>, success: string) {
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        setMessage(success);
        router.refresh();
      } else {
        setMessage(result.error ?? "Could not save.");
      }
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label htmlFor="enquiry-follow-up" className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
          Follow-up date
        </label>
        <input
          id="enquiry-follow-up"
          type="date"
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setMessage(null);
          }}
          disabled={pending}
          className="rounded-[var(--radius-blob)] border border-line bg-paper px-3.5 py-2.5 text-sm text-ink outline-none focus:border-gold-500"
        />
        <AdminButton
          size="sm"
          disabled={pending || !date}
          onClick={() =>
            run(() => setEnquiryFollowUp(enquiryId, new Date(`${date}T12:00:00Z`).toISOString()), "Follow-up date saved.")
          }
        >
          {pending ? "Saving…" : "Set"}
        </AdminButton>
        <AdminButton
          size="sm"
          variant="ghost"
          disabled={pending || !followUpAt}
          onClick={() => run(() => setEnquiryFollowUp(enquiryId, ""), "Follow-up cleared.")}
        >
          Clear
        </AdminButton>
        <AdminBadge tone={outcomeMeta.tone}>{outcomeMeta.label}</AdminBadge>
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <span className="text-xs uppercase tracking-[var(--tracking-overline)] text-ink-faint">
          Last contacted
        </span>
        <span className="text-sm text-ink">{formatTimestamp(lastContactedAt)}</span>
        <AdminButton
          size="sm"
          variant="secondary"
          disabled={pending}
          onClick={() =>
            run(
              () => setEnquiryLastContacted(enquiryId, new Date().toISOString()),
              "Contact timestamp recorded.",
            )
          }
        >
          Mark contacted now
        </AdminButton>
      </div>
      {message && <p className="text-xs text-ink-soft">{message}</p>}
    </div>
  );
}