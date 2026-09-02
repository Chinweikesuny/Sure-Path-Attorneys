import type { ReactNode } from "react";

/**
 * Authentication screen chrome: a calm dark backdrop the sign-in / bootstrap /
 * invitation / unauthorized cards sit on. Deliberately uncluttered and separate
 * from the public site and from the CMS shell.
 */
export default function AdminAuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col bg-navy-950 text-paper">
      <header className="border-b border-[var(--color-line-on-dark)]">
        <div className="mx-auto flex w-full max-w-[var(--container-width)] items-center justify-between px-[var(--gutter)] py-4">
          <div className="flex items-baseline gap-3">
            <span className="font-serif text-lg">Sure Path Attorneys</span>
            <span className="text-xs uppercase tracking-[var(--tracking-overline)] text-gold-300">
              Admin
            </span>
          </div>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-[var(--gutter)] py-[var(--spacing-section-sm)]">
        {children}
      </main>
      <footer className="border-t border-[var(--color-line-on-dark)]">
        <div className="mx-auto w-full max-w-[var(--container-width)] px-[var(--gutter)] py-4 text-xs text-paper/40">
          Sure Path Attorneys — Administrative Console · restricted access
        </div>
      </footer>
    </div>
  );
}