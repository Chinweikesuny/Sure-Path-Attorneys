import { requirePermission } from "@/lib/auth/session";
import { hasPermission, type Permission } from "@/lib/auth/rbac";
import { AdminPageHeader } from "@/components/admin/ui/admin-page-header";
import { AdminEmptyState } from "@/components/admin/ui/admin-empty-state";
import { AdminButton } from "@/components/admin/ui/admin-button";

type AdminModuleComingSoonProps = {
  /** Server-guard permission required to view this module. */
  permission: Permission;
  title: string;
  description: string;
  /** Which phase this module is delivered in (informational). */
  eta?: string;
  /** Permission required to enable a "New" primary action (a CREATEx grant). */
  createPermission?: Permission;
  createLabel?: string;
};

/**
 * Deliberate placeholder for a CMS module that lands in a later phase. The page
 * is still server-guarded: `requirePermission` runs before any markup renders,
 * so direct access is denied for roles without the module's VIEW permission.
 */
export async function AdminModuleComingSoon({
  permission,
  title,
  description,
  eta = "Phase 5B",
  createPermission,
  createLabel = "New",
}: AdminModuleComingSoonProps) {
  const current = await requirePermission(permission);
  const showCreate = createPermission
    ? hasPermission(current.admin.role, createPermission)
    : false;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-8">
      <AdminPageHeader title={title} description={description} />

      <AdminEmptyState
        title={`${title} is coming soon`}
        description={`This management module is scheduled for ${eta}. It will provide the workspace for managing this content.`}
        action={
          showCreate ? (
            <AdminButton variant="secondary" disabled>
              {createLabel}
            </AdminButton>
          ) : undefined
        }
      />
      <p className="text-center text-xs text-ink-faint">
        You are viewing this module with the {current.admin.role} role.
      </p>
    </div>
  );
}