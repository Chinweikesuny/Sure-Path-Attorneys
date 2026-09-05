import Link from "next/link";
import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/components/admin/security/forgot-password-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Forgot password",
  robots: { index: false, follow: false },
};

/**
 * Administrator password reset request (Phase 16). Public, unauthenticated
 * page that never reveals whether an address belongs to an administrator.
 */
export default async function ForgotPasswordPage() {
  return (
    <div className="w-full max-w-md rounded-[var(--radius-blob)] border border-line bg-paper p-8 shadow-[0_2px_24px_rgba(8,24,64,0.06)]">
      <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-gold-600">
        Sure Path Attorneys
      </p>
      <h1 className="mt-2 font-serif text-2xl text-navy-900">
        Forgot your password
      </h1>
      <p className="mt-3 text-sm text-ink-soft">
        Enter the email address on your administrator account. If it belongs to
        an administrator, we will send a reset link that is valid for 30
        minutes and can only be used once.
      </p>

      <ForgotPasswordForm />

      <p className="mt-6 border-t border-line pt-4 text-xs text-ink-faint">
        Remembered it?{" "}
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