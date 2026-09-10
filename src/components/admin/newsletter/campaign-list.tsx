import type { CampaignListItem } from "@/lib/admin/campaigns";
import { CAMPAIGN_STATUS_LABEL } from "@/lib/admin/campaigns";
import { AdminBadge } from "@/components/admin/ui/admin-badge";
import { CampaignDuplicateButton } from "@/components/admin/newsletter/campaign-duplicate-button";

type CampaignListProps = {
  campaigns: CampaignListItem[];
  /** NEWSLETTER_MANAGE admins can clone a campaign directly from the list. */
  canManage: boolean;
};

const STATUS_TONE: Record<CampaignListItem["status"], "neutral" | "navy" | "success" | "warning" | "danger"> = {
  DRAFT: "neutral",
  SENDING: "navy",
  SENT: "success",
  FAILED: "danger",
};

function formatDate(date: Date | null): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

/** Campaign list rows (server-rendered; actions live on each campaign's page). */
export function CampaignList({ campaigns, canManage }: CampaignListProps) {
  return (
    <ul className="divide-y divide-line">
      {campaigns.map((campaign) => (
        <li key={campaign.id} className="px-5 py-4 transition-colors hover:bg-sand">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <a href={`/admin/newsletter/campaigns/${campaign.id}`} className="min-w-0">
              <p className="truncate font-medium text-ink">{campaign.title}</p>
              <p className="mt-0.5 truncate text-xs text-ink-faint">{campaign.subject}</p>
            </a>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs text-ink-faint">
                {campaign.successCount}/{campaign.recipientCount} accepted
                {campaign.failureCount > 0 ? ` · ${campaign.failureCount} failed` : ""}
              </span>
              <AdminBadge tone={STATUS_TONE[campaign.status]}>
                {CAMPAIGN_STATUS_LABEL[campaign.status]}
              </AdminBadge>
              {canManage && campaign.status !== "SENDING" && (
                <CampaignDuplicateButton campaignId={campaign.id} />
              )}
            </div>
          </div>
          <div className="mt-2 text-xs text-ink-faint">
            Created {formatDate(campaign.createdAt)}
            {campaign.sentAt ? ` · Sent ${formatDate(campaign.sentAt)}` : ""}
          </div>
        </li>
      ))}
    </ul>
  );
}
