"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  sendCampaign,
  retryCampaign,
  type CampaignFormState,
} from "@/lib/admin/campaign-actions";
import { CAMPAIGN_RECIPIENT_CEILING } from "@/lib/email/campaign-constants";
import { AdminButton } from "@/components/admin/ui/admin-button";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";

type CampaignSendActionsProps = {
  campaignId: string;
  status: "DRAFT" | "SENDING" | "SENT" | "FAILED";
  recipientCount: number;
  successCount: number;
  failureCount: number;
  /** Confirmed (SUBSCRIBED) subscribers — only relevant for a DRAFT send. */
  eligibleCount?: number;
  canSend: boolean;
  /** Production site URL problem (server-computed) shown before sending. */
  siteUrlWarning: string | null;
};

export function CampaignSendActions({
  campaignId,
  status,
  recipientCount,
  successCount,
  failureCount,
  eligibleCount = 0,
  canSend,
  siteUrlWarning,
}: CampaignSendActionsProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [confirmSend, setConfirmSend] = useState(false);
  const [confirmRetry, setConfirmRetry] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function run(action: typeof sendCampaign) {
    setBusy(true);
    setError(null);
    setNotice(null);
    const formData = new FormData();
    formData.set("id", campaignId);
    const result: CampaignFormState = await action({} as CampaignFormState, formData);
    setBusy(false);
    if (result.ok) {
      setNotice(result.message ?? "Done.");
      router.refresh();
    } else {
      setError(result.error ?? "The action could not be completed.");
    }
  }

  function handleSend() {
    setConfirmSend(false);
    void run(sendCampaign);
  }

  function handleRetry() {
    setConfirmRetry(false);
    void run(retryCampaign);
  }

  const draftRange =
    eligibleCount > 0 ? `${eligibleCount} confirmed subscriber${eligibleCount === 1 ? "" : "s"}` : "no confirmed subscribers";

  return (
    <div className="space-y-4">
      {error && (
        <div
          role="alert"
          className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          {error}
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-[var(--radius-blob)] border border-green-700/30 bg-green-50 px-4 py-3 text-sm text-green-800"
        >
          {notice}
        </div>
      )}

      {status === "DRAFT" ? (
        <div className="rounded-[var(--radius-blob)] border border-line bg-paper p-5">
          <h3 className="font-serif text-lg text-navy-900">Send this campaign</h3>
          <p className="mt-2 text-sm text-ink-soft">
            Delivered to <span className="font-medium text-ink">{draftRange}</span> at the current
            site URL{siteUrlWarning ? " — which has a problem (see below)" : ""}. The maximum
            supported per send is {CAMPAIGN_RECIPIENT_CEILING} recipients; for larger audiences the
            campaign must be segmented before sending. Sending cannot be undone.
          </p>
          {siteUrlWarning && (
            <p className="mt-3 rounded-[var(--radius-blob)] border border-amber-700/30 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {siteUrlWarning}
            </p>
          )}
          <div className="mt-4">
            <AdminButton
              variant="primary"
              disabled={busy || !canSend}
              onClick={() => setConfirmSend(true)}
            >
              {canSend ? "Send now" : "You cannot send campaigns"}
            </AdminButton>
          </div>
        </div>
      ) : (
        <div className="rounded-[var(--radius-blob)] border border-line bg-paper p-5">
          <h3 className="font-serif text-lg text-navy-900">Send outcome</h3>
          <dl className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <dt className="text-xs text-ink-faint">Recipients</dt>
              <dd className="mt-1 text-lg font-medium text-ink">{recipientCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-faint">Provider-accepted</dt>
              <dd className="mt-1 text-lg font-medium text-green-700">{successCount}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-faint">Failed</dt>
              <dd className="mt-1 text-lg font-medium text-red-700">{failureCount}</dd>
            </div>
          </dl>
          {siteUrlWarning && (
            <p className="mt-4 rounded-[var(--radius-blob)] border border-amber-700/30 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              {siteUrlWarning}
            </p>
          )}
          {canSend && failureCount > 0 && (
            <div className="mt-4">
              <AdminButton
                variant="secondary"
                disabled={busy || status === "SENDING"}
                onClick={() => setConfirmRetry(true)}
              >
                Retry {failureCount} failed
              </AdminButton>
            </div>
          )}
        </div>
      )}

      <AdminConfirmDialog
        open={confirmSend}
        onClose={() => setConfirmSend(false)}
        onConfirm={handleSend}
        title="Send this campaign?"
        description={`This will email the campaign to ${draftRange}. This cannot be undone. Progress is reported as provider acceptance only — there is no delivery tracking.`}
        confirmLabel="Send campaign"
        busy={busy}
      />
      <AdminConfirmDialog
        open={confirmRetry}
        onClose={() => setConfirmRetry(false)}
        onConfirm={handleRetry}
        title="Retry failed sends?"
        description={`This re-sends only the ${failureCount} failed recipient${failureCount === 1 ? "" : "s"} with a fresh unsubscribe link. Successful sends are never re-sent.`}
        confirmLabel="Retry"
        busy={busy}
      />
    </div>
  );
}
