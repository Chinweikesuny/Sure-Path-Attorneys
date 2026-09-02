import { requirePermission } from "@/lib/auth/session";
import { getPracticeAreasForSelect } from "@/lib/admin/team";
import {
  AdminPageHeader,
  AdminButton,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { TeamMemberForm } from "@/components/admin/team/team-member-form";
import { AdminCard } from "@/components/admin/ui/admin-card";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminTeamNewPage() {
  const current = await requirePermission("TEAM_CREATE");
  const practiceAreaOptions = await getPracticeAreasForSelect();

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Our People", href: "/admin/team" },
          { label: "New member" },
        ]}
      />
      <AdminPageHeader
        title="Add a team member"
        description="Create a profile for the public Our People page. You can save a draft now and publish later."
        action={
          <AdminButton href="/admin/team" variant="secondary" size="sm">
            Back to list
          </AdminButton>
        }
      />

      <AdminCard className="p-5 sm:p-8">
        <TeamMemberForm
          mode="create"
          practiceAreaOptions={practiceAreaOptions}
          role={current.admin.role}
        />
      </AdminCard>
    </div>
  );
}