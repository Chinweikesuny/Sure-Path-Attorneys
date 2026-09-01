import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Unauthorised",
  robots: { index: false, follow: false },
};

export default function UnauthorizedPage() {
  return (
    <div className="flex flex-1 items-center justify-center px-[var(--gutter)] py-[var(--spacing-section-sm)]">
      <div className="w-full max-w-md rounded-[var(--radius-blob)] border border-line bg-paper p-8 text-center">
        <p className="text-xs uppercase tracking-[var(--tracking-overline)] text-gold-600">
          403
        </p>
        <h1 className="mt-2 font-serif text-2xl text-navy-900">
          Access denied
        </h1>
        <p className="mt-3 text-sm text-ink-soft">
          Your Google account is authenticated but is not authorised for the
          administration area. This usually means your account has not been
          granted administrator access, or your administrator status is
          restricted (for example suspended or disabled).
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            href="/admin/login"
            className="inline-flex items-center rounded-[var(--radius-blob)] bg-navy-800 px-6 py-3 text-sm font-medium text-paper transition-colors duration-[var(--duration-fast)] hover:bg-navy-700"
          >
            Back to sign in
          </Link>
          <Link
            href="/"
            className="inline-flex items-center rounded-[var(--radius-blob)] px-6 py-3 text-sm font-medium text-navy-800 hover:bg-navy-800/5"
          >
            Public website
          </Link>
        </div>
      </div>
    </div>
  );
}