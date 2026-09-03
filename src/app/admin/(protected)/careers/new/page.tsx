import { requirePermission } from "@/lib/auth/session";
import {
  AdminPageHeader,
  AdminButton,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { JobEditor } from "@/components/admin/careers/job-editor";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminCareersNewPage() {
  const current = await requirePermission("CAREER_CREATE");

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Careers", href: "/admin/careers" },
          { label: "New vacancy" },
        ]}
      />
      <AdminPageHeader
        title="Create a vacancy"
        description="Define a new position. You can save a draft now and publish later."
        action={
          <AdminButton href="/admin/careers" variant="secondary" size="sm">
            Back to list
          </AdminButton>
        }
      />

      <AdminCard className="p-5 sm:p-8">
        <JobEditor mode="create" role={current.admin.role} />
      </AdminCard>
    </div>
  );
}
