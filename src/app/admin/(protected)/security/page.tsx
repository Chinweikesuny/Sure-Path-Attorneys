import Link from "next/link";
import { db } from "@/lib/db";
import { requireAdmin } from "@/lib/auth/session";
import { AdminPageHeader } from "@/components/admin/ui/admin-page-header";
import { AdminCard } from "@/components/admin/ui/admin-card";
import {
  ChangePasswordForm,
  SetPasswordForm,
} from "@/components/admin/security/security-forms";

export const dynamic = "force-dynamic";

/**
 * Account security (Phase 16). Self-service only: any ACTIVE administrator may
 * set (first time) or change their own password. Google OAuth remains the
 * primary sign-in; the password is an additional credential for the
 * administrator's own identity — never managed by another admin.
 */
export default async function AccountSecurityPage() {
  const current = await requireAdmin();

  const credential = await db.account.findFirst({
    where: { userId: current.user.id, providerId: "credential" },
    select: { password: true },
  });
  const hasPassword = Boolean(credential?.password);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <AdminPageHeader
        title="Account Security"
        description="Manage your administrator password. Google sign-in remains available and unaffected."
      />

      <AdminCard
        title={hasPassword ? "Change password" : "Set password"}
        description={
          hasPassword
            ? "Changing your password signs out every other session while keeping this one open."
            : "You have not set a password yet. Once set, you can sign in with it as an alternative to Google."
        }
      >
        {hasPassword ? <ChangePasswordForm /> : <SetPasswordForm />}
      </AdminCard>

      <p className="max-w-3xl text-sm leading-relaxed text-ink-faint">
        Forgot your password? Use the{" "}
        <Link
          href="/admin/forgot-password"
          className="font-medium text-navy-800 underline decoration-gold-500 underline-offset-2 hover:text-gold-600"
        >
          forgot password
        </Link>{" "}
        flow from the sign-in page. A reset signs out every device.
      </p>
    </div>
  );
}