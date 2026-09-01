import { redirect } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { isBootstrapEligible } from "@/lib/auth/session";
import { BootstrapTokenForm } from "@/components/admin/bootstrap-token-form";

export const metadata: Metadata = {
  title: "Bootstrap Super Admin",
  robots: { index: false, follow: false },
};

export default async function BootstrapPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) redirect("/admin/login");

  if (!(await isBootstrapEligible())) {
    // An active administrator already exists (or the token was cleared):
    // the bootstrap window is closed.
    redirect("/admin");
  }

  return (
    <div className="flex flex-1 items-center justify-center px-[var(--gutter)] py-[var(--spacing-section-sm)]">
      <div className="w-full max-w-md rounded-[var(--radius-blob)] border border-line bg-paper p-8">
        <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-gold-600">
          First run
        </p>
        <h1 className="mt-2 font-serif text-2xl text-navy-900">
          Create the initial Super Admin
        </h1>
        <p className="mt-3 text-sm text-ink-soft">
          No administrator exists yet. Enter the one-time bootstrap token held
          in your environment (<code className="text-xs">ADMIN_BOOTSTRAP_TOKEN</code>{" "}
          — never committed to source or sent to the browser) to grant the
          currently signed-in Google account full administrator control.
        </p>
        <BootstrapTokenForm email={session.user.email} />
        <p className="mt-6 border-t border-line pt-4 text-xs leading-relaxed text-ink-faint">
          After this succeeds, remove the token from your environment. The
          bootstrap flow then becomes unavailable.
        </p>
      </div>
    </div>
  );
}