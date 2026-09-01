import { redirect } from "next/navigation";
import { headers } from "next/headers";
import type { Metadata } from "next";
import { auth, googleConfigured } from "@/lib/auth";
import { GoogleSignInButton } from "@/components/admin/google-sign-in-button";

export const metadata: Metadata = {
  title: "Administrator sign in",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (session?.user) redirect("/admin");

  return (
    <div className="flex flex-1 items-center justify-center px-[var(--gutter)] py-[var(--spacing-section-sm)]">
      <div className="w-full max-w-md rounded-[var(--radius-blob)] border border-line bg-paper p-8 shadow-[0_2px_24px_rgba(8,24,64,0.06)]">
        <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-gold-600">
          Sure Path Attorneys
        </p>
        <h1 className="mt-2 font-serif text-2xl text-navy-900">Administrator sign in</h1>
        <p className="mt-3 text-sm text-ink-soft">
          Administrators sign in with Google. An account is only admitted if it
          has been granted administrator status by the firm — Google alone does
          not grant access.
        </p>

        <div className="mt-6">
          {googleConfigured ? (
            <GoogleSignInButton />
          ) : (
            <div className="rounded-[var(--radius-blob)] border border-line bg-sand p-4 text-sm text-ink-faint">
              Google sign-in is not configured yet. Set{" "}
              <code className="text-xs">AUTH_GOOGLE_ID</code> and{" "}
              <code className="text-xs">AUTH_GOOGLE_SECRET</code> to enable it.
            </div>
          )}
        </div>

        <p className="mt-6 border-t border-line pt-4 text-xs leading-relaxed text-ink-faint">
          Unauthorised Google accounts are rejected. Administrator access is
          provisioned exclusively through the Super Admin bootstrap (Phase 4)
          or an administrator invitation.
        </p>
      </div>
    </div>
  );
}