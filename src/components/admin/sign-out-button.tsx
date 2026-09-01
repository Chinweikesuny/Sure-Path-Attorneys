"use client";

import { authClient } from "@/lib/auth-client";

export function SignOutButton() {
  return (
    <button
      type="button"
      onClick={() => void authClient.signOut({ callbackURL: "/admin/login" })}
      className="rounded-[var(--radius-blob)] border border-line px-4 py-2 text-sm text-ink-soft transition-colors duration-[var(--duration-fast)] hover:border-navy-800 hover:text-navy-800"
    >
      Sign out
    </button>
  );
}