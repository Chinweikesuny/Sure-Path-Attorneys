"use client";

import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  return (
    <button
      type="button"
      onClick={() => void authClient.signOut({ callbackURL: "/admin/login" })}
      className="rounded-[var(--radius-blob)] border border-line px-3 py-2 text-sm text-ink-soft transition-colors duration-[var(--duration-fast)] hover:border-navy-800 hover:text-navy-800 sm:px-4"
      aria-label="Sign out"
    >
      <span className="sm:hidden">Exit</span>
      <span className="hidden sm:inline">Sign out</span>
    </button>
  );
}
