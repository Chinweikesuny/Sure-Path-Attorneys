"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

/**
 * Accepts a single-use invitation by posting the URL token. Requires an active
 * authenticated session (the page that renders this form enforces it) and that
 * the authenticated Google email equals the invited email.
 */
export function AcceptInvitationForm({ token }: { token: string }) {
  const router = useRouter();
  const [state, setState] = useState<
    { type: "idle" } | { type: "submitting" } | { type: "error"; message: string }
  >({ type: "idle" });

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ type: "submitting" });
    const response = await fetch("/api/admin/invitations/accept", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token }),
    });
    if (response.ok) {
      router.push("/admin");
      router.refresh();
      return;
    }
    const data = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    if (response.status === 401) {
      router.push(`/admin/login?next=/admin/invite/${encodeURIComponent(token)}`);
      return;
    }
    setState({ type: "error", message: data?.error ?? "Acceptance failed." });
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <p className="text-sm text-ink-soft">
        Accepting this invitation grants you administrator access with the role
        set by the inviter. Sign in must match the invited email address.
      </p>
      {state.type === "error" && (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={state.type === "submitting"}
        className="inline-flex w-full items-center justify-center rounded-[var(--radius-blob)] bg-navy-800 px-6 py-3 text-sm font-medium text-paper transition-colors duration-[var(--duration-fast)] hover:bg-navy-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {state.type === "submitting" ? "Accepting…" : "Accept invitation"}
      </button>
    </form>
  );
}