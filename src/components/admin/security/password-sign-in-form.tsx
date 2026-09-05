"use client";

import { useState } from "react";
import type { FormEvent } from "react";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { Field, TextInput } from "@/components/admin/team/fields";
import { AdminButton } from "@/components/admin/ui/admin-button";

/**
 * Email/password sign-in for administrators (Phase 16). Password is an
 * additional credential on top of Google OAuth; a credential Account only
 * exists after the administrator set one up, and sign-in stays on the native
 * Better Auth `/sign-in/email` endpoint (sessions + cookies handled there).
 */
export function PasswordSignInForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      const result = await authClient.signIn.email({
        email,
        password,
        rememberMe: true,
      });
      if (result?.error) throw result.error;
      router.replace("/admin");
      router.refresh();
    } catch {
      setError("Incorrect email or password.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
      <Field label="Email" htmlFor="password-email">
        <TextInput
          name="email"
          type="email"
          autoComplete="username"
          value={email}
          onChange={setEmail}
          placeholder="you@firm.example"
          disabled={pending}
        />
      </Field>
      <Field label="Password" htmlFor="password-credential">
        <TextInput
          name="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
          placeholder="Your administrator password"
          disabled={pending}
        />
      </Field>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <AdminButton type="submit" className="w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in with password"}
      </AdminButton>
    </form>
  );
}