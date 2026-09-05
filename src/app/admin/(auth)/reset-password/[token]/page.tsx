import Link from "next/link";
import type { Metadata } from "next";
import { RESET_LINK_ANNOTATION } from "@/lib/admin/security-form";
import { ResetPasswordForm } from "@/components/admin/security/reset-password-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Reset password",
  robots: { index: false, follow: false },
};

/**
 * Password-reset completion (Phase 16). Public and token-aware: the token from
 * the email link is validated (single-use, 30-minute expiry, administrator
 * eligibility) entirely in the server action; no credential is persisted here.
 */
export default async function ResetPasswordPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  return (
    <div className="w-full max-w-md rounded-[var(--radius-blob)] border border-line bg-paper p-8 shadow-[0_2px_24px_rgba(8,24,64,0.06)]">
      <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-gold-600">
        Sure Path Attorneys
      </p>
      <h1 className="mt-2 font-serif text-2xl text-navy-900">
        Choose a new password
      </h1>
      <p className="mt-3 text-sm text-ink-soft">{RESET_LINK_ANNOTATION}</p>

      <ResetPasswordForm token={token} />

      <p className="mt-6 border-t border-line pt-4 text-xs text-ink-faint">
        Not expecting this? You can safely close this page — your password only
        changes if you submit a new one.{" "}
        <Link
          href="/admin/login"
          className="font-medium text-navy-800 underline decoration-gold-500 underline-offset-2 hover:text-gold-600"
        >
          Back to sign in
        </Link>
      </p>
    </div>
  );
}