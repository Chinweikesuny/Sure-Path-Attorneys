import { notFound } from "next/navigation";
import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import { getCampaign, countEligibleRecipients, countUnsubscribesSince } from "@/lib/admin/campaigns";
import { productionSiteUrlError } from "@/lib/email/campaign-engine";
import { renderCampaignForDispatch } from "@/lib/email/campaign-dispatch";
import { CAMPAIGN_RECIPIENT_CEILING } from "@/lib/email/campaign-constants";
import { CAMPAIGN_STATUS_LABEL } from "@/lib/admin/campaigns";
import { AdminPageHeader, AdminCard, AdminBreadcrumbs, AdminBadge } from "@/components/admin/ui";
import { CampaignEditor } from "@/components/admin/newsletter/campaign-editor";
import { CampaignSendActions } from "@/components/admin/newsletter/campaign-send-actions";
import { CampaignDuplicateButton } from "@/components/admin/newsletter/campaign-duplicate-button";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ id: string }>;
};

const STATUS_TONE: Record<"DRAFT" | "SENDING" | "SENT" | "FAILED", "neutral" | "navy" | "success" | "danger"> = {
  DRAFT: "neutral",
  SENDING: "navy",
  SENT: "success",
  FAILED: "danger",
};

export default async function CampaignDetailPage({ params }: Props) {
  const { id } = await params;
  const current = await requirePermission("NEWSLETTER_VIEW");
  const canManage = hasPermission(current.admin.role, "NEWSLETTER_MANAGE");
  const canSend = hasPermission(current.admin.role, "NEWSLETTER_SEND");

  const campaign = await getCampaign(id);
  if (!campaign) notFound();

  const [eligibleCount, siteUrlWarning] = await Promise.all([
    canSend ? countEligibleRecipients().catch(() => 0) : Promise.resolve(0),
    Promise.resolve(productionSiteUrlError()),
  ]);

  const editable = campaign.status === "DRAFT" && canManage;

  let renderedBody: string | null = null;
  if (!editable) {
    const rendered = await renderCampaignForDispatch(campaign.bodyMarkdown);
    renderedBody = rendered.html;
  }

  const unsubscribeDelta = campaign.sentAt ? await countUnsubscribesSince(campaign.id) : null;

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Newsletter", href: "/admin/newsletter" },
          { label: "Campaigns", href: "/admin/newsletter/campaigns" },
          { label: campaign.title },
        ]}
      />
      <div className="flex items-start justify-between gap-4">
        <AdminPageHeader
          title={campaign.title}
          description={campaign.subject}
        />
        <div className="flex items-center gap-3">
          <AdminBadge tone={STATUS_TONE[campaign.status]}>
            {CAMPAIGN_STATUS_LABEL[campaign.status]}
          </AdminBadge>
          {canManage && campaign.status !== "SENDING" && (
            <CampaignDuplicateButton campaignId={campaign.id} />
          )}
        </div>
      </div>

      {editable ? (
        <AdminCard>
          <CampaignEditor
            mode="edit"
            initial={{
              id: campaign.id,
              title: campaign.title,
              subject: campaign.subject,
              bodyMarkdown: campaign.bodyMarkdown,
            }}
          />
        </AdminCard>
      ) : (
        <AdminCard>
          <div className="space-y-6 p-5">
            <div>
              <h2 className="font-serif text-lg text-navy-900">Body</h2>
              <div
                className="prose-sm mt-3 max-w-none text-sm leading-relaxed text-ink [&_a]:text-navy-700 [&_a]:underline"
                // Rendered through the server-side remark → rehype-sanitize
                // pipeline, so the HTML is safe to embed here.
                dangerouslySetInnerHTML={{ __html: renderedBody ?? "" }}
              />
            </div>
            <dl className="grid grid-cols-2 gap-4 border-t border-line pt-5 text-sm">
              <div>
                <dt className="text-xs text-ink-faint">Created</dt>
                <dd className="mt-1 text-ink">{formatDate(campaign.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-xs text-ink-faint">Created by</dt>
                <dd className="mt-1 text-ink">{campaign.createdByName ?? "—"}</dd>
              </div>
              {campaign.sentAt ? (
                <div>
                  <dt className="text-xs text-ink-faint">Last sent</dt>
                  <dd className="mt-1 text-ink">{formatDate(campaign.sentAt)}</dd>
                </div>
              ) : null}
              {unsubscribeDelta !== null ? (
                <div title="Unsubscribe requests recorded after the last send date.">
                  <dt className="text-xs text-ink-faint">Unsubscribes since sent</dt>
                  <dd className="mt-1 text-ink">{unsubscribeDelta}</dd>
                </div>
              ) : null}
              <div>
                <dt className="text-xs text-ink-faint">Send ceiling</dt>
                <dd className="mt-1 text-ink">{CAMPAIGN_RECIPIENT_CEILING} recipients</dd>
              </div>
            </dl>
            {unsubscribeDelta !== null && (
              <p className="mt-4 text-xs text-ink-faint">
                The opt-out figure counts every unsubscribe request recorded after the last send
                date. With no delivery tracking, it is not proof that this campaign caused those
                opt-outs.
              </p>
            )}
          </div>
        </AdminCard>
      )}

      <AdminCard>
        <CampaignSendActions
          campaignId={campaign.id}
          status={campaign.status}
          recipientCount={campaign.recipientCount}
          successCount={campaign.successCount}
          failureCount={campaign.failureCount}
          eligibleCount={eligibleCount}
          canSend={canSend}
          siteUrlWarning={siteUrlWarning}
        />
      </AdminCard>
    </div>
  );
}

function formatDate(date: Date | null): string {
  if (!date) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}