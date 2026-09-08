import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/rbac";
import { AdminPageHeader, AdminCard, AdminBreadcrumbs } from "@/components/admin/ui";
import { CampaignEditor } from "@/components/admin/newsletter/campaign-editor";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function NewCampaignPage() {
  const current = await requirePermission("NEWSLETTER_MANAGE");
  if (!hasPermission(current.admin.role, "NEWSLETTER_MANAGE")) {
    return (
      <AdminPageHeader
        title="New campaign"
        description="You are not authorised to create newsletter campaigns."
      />
    );
  }

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Newsletter", href: "/admin/newsletter" },
          { label: "Campaigns", href: "/admin/newsletter/campaigns" },
          { label: "New campaign" },
        ]}
      />
      <AdminPageHeader title="New campaign" description="Compose a newsletter to confirmed subscribers." />
      <AdminCard>
        <CampaignEditor mode="create" />
      </AdminCard>
    </div>
  );
}
