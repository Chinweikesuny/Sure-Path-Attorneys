"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { NewsletterSubscriberListItem } from "@/lib/admin/newsletter";
import {
  adminReactivateSubscriber,
  adminUnsubscribeSubscriber,
  deleteNewsletterSubscriber,
  exportNewsletterSubscribers,
  type NewsletterAdminState,
  type NewsletterExportState,
} from "@/lib/admin/newsletter-actions";
import {
  AdminTable,
  AdminTableRow,
  AdminTableCell,
} from "@/components/admin/ui/admin-table";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminBadge } from "@/components/admin/ui/admin-badge";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";

type NewsletterTableProps = {
  subscribers: NewsletterSubscriberListItem[];
  canManage: boolean;
};

type Tone = "neutral" | "success" | "warning";

const STATUS_TONE: Record<NewsletterSubscriberListItem["status"], Tone> = {
  PENDING: "warning",
  SUBSCRIBED: "success",
  UNSUBSCRIBED: "neutral",
};

const STATUS_LABEL: Record<NewsletterSubscriberListItem["status"], string> = {
  PENDING: "Pending",
  SUBSCRIBED: "Subscribed",
  UNSUBSCRIBED: "Unsubscribed",
};

function formatDate(date: Date | string | null): string {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(d);
}

/** Trigger a client-side download of the server-built CSV. */
function downloadCsv(state: Extract<NewsletterExportState, { ok: true }>) {
  const blob = new Blob([`\uFEFF${state.csv}`], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = state.filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function NewsletterTable({ subscribers, canManage }: NewsletterTableProps) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<NewsletterSubscriberListItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exportScope, setExportScope] = useState<"active" | "all">("active");
  const [exportBusy, setExportBusy] = useState(false);

  async function runAction(
    id: string,
    action: (formData: FormData) => Promise<NewsletterAdminState>,
  ) {
    setBusyId(id);
    setError(null);
    const formData = new FormData();
    formData.set("id", id);
    const result = await action(formData);
    setBusyId(null);
    if (result.ok) {
      router.refresh();
    } else {
      setError(result.error ?? "The subscriber could not be updated.");
    }
  }

  async function handleExport() {
    setExportBusy(true);
    setError(null);
    const formData = new FormData();
    formData.set("scope", exportScope);
    const result = await exportNewsletterSubscribers(formData);
    setExportBusy(false);
    if (result.ok) {
      downloadCsv(result);
    } else {
      setError(result.error ?? "The export could not be generated.");
    }
  }

  async function confirmDelete() {
    if (!pendingDelete) return;
    await runAction(pendingDelete.id, deleteNewsletterSubscriber);
    setPendingDelete(null);
  }

  const headers = ["Email", "Status", "Source", "Confirmed", "Unsubscribed", "Created"];
  if (canManage) headers.push("Actions");

  return (
    <>
      {canManage ? (
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-4">
          <label htmlFor="newsletter-export-scope" className="text-sm text-ink-soft">
            Export scope
          </label>
          <select
            id="newsletter-export-scope"
            value={exportScope}
            onChange={(e) => setExportScope(e.target.value as "active" | "all")}
            className="rounded-[var(--radius-blob)] border border-line bg-paper px-3 py-2 text-sm text-ink outline-none focus:border-gold-500"
          >
            <option value="active">Active (excludes unsubscribed)</option>
            <option value="all">All subscribers (includes unsubscribed)</option>
          </select>
          <AdminButton size="sm" variant="secondary" onClick={() => void handleExport()} disabled={exportBusy}>
            {exportBusy ? "Exporting…" : "Export CSV"}
          </AdminButton>
        </div>
      ) : null}

      <AdminTable headers={headers} caption="Newsletter subscribers">
        {subscribers.map((subscriber) => (
          <AdminTableRow key={subscriber.id}>
            <AdminTableCell strong>
              <span className="font-medium text-ink">{subscriber.email}</span>
              {subscriber.source ? (
                <div className="text-xs text-ink-faint">{subscriber.source}</div>
              ) : null}
            </AdminTableCell>
            <AdminTableCell>
              <AdminBadge tone={STATUS_TONE[subscriber.status]}>
                {STATUS_LABEL[subscriber.status]}
              </AdminBadge>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{subscriber.source ?? "—"}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(subscriber.confirmedAt)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(subscriber.unsubscribedAt)}</span>
            </AdminTableCell>
            <AdminTableCell>
              <span className="text-xs text-ink-soft">{formatDate(subscriber.createdAt)}</span>
            </AdminTableCell>
            {canManage ? (
              <AdminTableCell>
                <div className="flex items-center gap-2">
                  {subscriber.status === "SUBSCRIBED" ? (
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      disabled={busyId === subscriber.id}
                      onClick={() => void runAction(subscriber.id, adminUnsubscribeSubscriber)}
                    >
                      Unsubscribe
                    </AdminButton>
                  ) : null}
                  {subscriber.status === "UNSUBSCRIBED" ? (
                    <AdminButton
                      size="sm"
                      variant="ghost"
                      disabled={busyId === subscriber.id}
                      onClick={() => void runAction(subscriber.id, adminReactivateSubscriber)}
                    >
                      Reactivate
                    </AdminButton>
                  ) : null}
                  <AdminButton
                    size="sm"
                    variant="ghost"
                    onClick={() => setPendingDelete(subscriber)}
                  >
                    Delete
                  </AdminButton>
                </div>
              </AdminTableCell>
            ) : null}
          </AdminTableRow>
        ))}
      </AdminTable>

      {error ? (
        <div role="alert" className="px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <AdminConfirmDialog
        open={!!pendingDelete}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => void confirmDelete()}
        title={`Delete ${pendingDelete?.email ?? "this subscriber"}?`}
        description="This permanently removes the subscriber's email address and subscription history. It does not affect any other record in the system. This cannot be undone."
        confirmLabel="Delete subscriber"
        busy={busyId === pendingDelete?.id}
      />
    </>
  );
}