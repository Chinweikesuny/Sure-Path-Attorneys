"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { duplicateCampaign } from "@/lib/admin/campaign-actions";
import { AdminButton } from "@/components/admin/ui/admin-button";

type CampaignDuplicateButtonProps = {
  campaignId: string;
};

/**
 * Clone a campaign as a fresh DRAFT (Phase 24). Falls through to the new draft
 * so the team can immediately adjust the copy before sending. Errors (e.g.
 * SENDING campaigns) render inline.
 */
export function CampaignDuplicateButton({ campaignId }: CampaignDuplicateButtonProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDuplicate() {
    setBusy(true);
    setError(null);
    const result = await duplicateCampaign(campaignId);
    setBusy(false);
    if (result.ok && result.id) {
      router.push(`/admin/newsletter/campaigns/${result.id}`);
      return;
    }
    setError(result.error ?? "The campaign could not be duplicated.");
  }

  return (
    <span>
      <AdminButton type="button" variant="ghost" size="sm" disabled={busy} onClick={() => void handleDuplicate()}>
        {busy ? "Duplicating…" : "Duplicate"}
      </AdminButton>
      {error && <span className="block text-xs text-red-700">{error}</span>}
    </span>
  );
}