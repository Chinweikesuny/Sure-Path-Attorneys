import { AdminModuleComingSoon } from "@/components/admin/admin-module-coming-soon";

export const dynamic = "force-dynamic";

export default function AdminAuditPage() {
  return (
    <AdminModuleComingSoon
      permission="AUDIT_VIEW"
      title="Audit Log"
      description="Review the append-only trail of administrative actions."
      eta="Phase 5C"
    />
  );
}