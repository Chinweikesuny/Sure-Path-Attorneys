import { requirePermission } from "@/lib/auth/session";
import {
  AdminPageHeader,
  AdminButton,
  AdminBreadcrumbs,
} from "@/components/admin/ui";
import { AdminCard } from "@/components/admin/ui/admin-card";
import { PracticeAreaEditor } from "@/components/admin/practice-areas/practice-area-editor";

export const dynamic = "force-dynamic";

export const metadata = {
  robots: { index: false, follow: false },
};

export default async function AdminPracticeAreasNewPage() {
  const current = await requirePermission("PRACTICE_CREATE");

  return (
    <div className="mx-auto w-full max-w-4xl space-y-8">
      <AdminBreadcrumbs
        items={[
          { label: "Admin", href: "/admin" },
          { label: "Practice Areas", href: "/admin/practice-areas" },
          { label: "New practice area" },
        ]}
      />
      <AdminPageHeader
        title="Add a practice area"
        description="Author the profile, services and public ordering. You can save a draft now and publish later."
        action={
          <AdminButton href="/admin/practice-areas" variant="secondary" size="sm">
            Back to list
          </AdminButton>
        }
      />

      <AdminCard className="p-5 sm:p-8">
        <PracticeAreaEditor mode="create" role={current.admin.role} />
      </AdminCard>
    </div>
  );
}