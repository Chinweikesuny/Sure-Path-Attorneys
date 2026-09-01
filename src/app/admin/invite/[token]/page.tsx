import Link from "next/link";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { getCurrentAdmin } from "@/lib/auth/session";
import { GoogleSignInButton } from "@/components/admin/google-sign-in-button";
import { AcceptInvitationForm } from "@/components/admin/accept-invitation-form";

export const metadata: Metadata = {
  title: "Administrator invitation",
  robots: { index: false, follow: false },
};

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const session = await auth.api.getSession({ headers: await headers() });

  if (!session?.user) {
    return (
      <div className="flex flex-1 items-center justify-center px-[var(--gutter)] py-[var(--spacing-section-sm)]">
        <div className="w-full max-w-md rounded-[var(--radius-blob)] border border-line bg-paper p-8">
          <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-gold-600">
            Invitation
          </p>
          <h1 className="mt-2 font-serif text-2xl text-navy-900">
            Join the administration team
          </h1>
          <p className="mt-3 text-sm text-ink-soft">
            You have been invited to administer the Sure Path Attorneys website.
            Sign in with the Google account that matches the invited email
            address to accept.
          </p>
          <div className="mt-6">
            <GoogleSignInButton callbackURL={`/admin/invite/${token}`} />
          </div>
        </div>
      </div>
    );
  }

  const current = await getCurrentAdmin();
  if (current?.admin.status === "ACTIVE") {
    return (
      <div className="flex flex-1 items-center justify-center px-[var(--gutter)] py-[var(--spacing-section-sm)]">
        <div className="w-full max-w-md rounded-[var(--radius-blob)] border border-line bg-paper p-8">
          <h1 className="font-serif text-2xl text-navy-900">
            You are already an administrator
          </h1>
          <p className="mt-3 text-sm text-ink-soft">
            Your account is active. There is nothing to accept.
          </p>
          <div className="mt-6">
            <Link
              href="/admin"
              className="inline-flex items-center rounded-[var(--radius-blob)] bg-navy-800 px-6 py-3 text-sm font-medium text-paper hover:bg-navy-700"
            >
              Go to admin
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 items-center justify-center px-[var(--gutter)] py-[var(--spacing-section-sm)]">
      <div className="w-full max-w-md rounded-[var(--radius-blob)] border border-line bg-paper p-8">
        <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-gold-600">
          Invitation
        </p>
        <h1 className="mt-2 font-serif text-2xl text-navy-900">
          Accept your invitation
        </h1>
        <p className="mt-3 text-sm text-ink-soft">
          Signed in as <span className="font-medium text-ink">{session.user.email}</span>.
          Accepting will activate your administrator account. The signed-in
          Google email must match the invited email address.
        </p>
        <AcceptInvitationForm token={token} />
      </div>
    </div>
  );
}