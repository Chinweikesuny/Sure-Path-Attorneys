"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function BootstrapTokenForm({ email }: { email: string }) {
  const router = useRouter();
  const [token, setToken] = useState("");
  const [state, setState] = useState<
    { type: "idle" } | { type: "submitting" } | { type: "error"; message: string }
  >({ type: "idle" });

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setState({ type: "submitting" });
    const response = await fetch("/api/admin/bootstrap", {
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
    setState({ type: "error", message: data?.error ?? "Bootstrap failed." });
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <p className="text-sm text-ink-soft">
        You are signed in as{" "}
        <span className="font-medium text-ink">{email}</span>. Enter the
        one-time bootstrap token from your environment to create the initial
        Super Admin.
      </p>
      <input
        type="password"
        autoComplete="off"
        value={token}
        onChange={(event) => setToken(event.target.value)}
        placeholder="Admin bootstrap token"
        className="w-full rounded-[var(--radius-blob)] border border-line bg-paper px-4 py-3 text-sm text-ink outline-none placeholder:text-ink-faint focus:border-gold-500"
      />
      {state.type === "error" && (
        <p role="alert" className="text-sm text-red-700">
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={state.type === "submitting" || !token}
        className="inline-flex w-full items-center justify-center rounded-[var(--radius-blob)] bg-navy-800 px-6 py-3 text-sm font-medium text-paper transition-colors duration-[var(--duration-fast)] hover:bg-navy-700 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {state.type === "submitting" ? "Verifying…" : "Create Super Admin"}
      </button>
    </form>
  );
}