"use client";

import Link from "next/link";
import { useActionState } from "react";
import type { SecurityFormState } from "@/lib/admin/security-form";
import { completeAdminPasswordReset } from "@/lib/admin/security-actions";
import { Field, inputClass } from "@/components/admin/team/fields";
import { AdminButton } from "@/components/admin/ui/admin-button";

/**
 * Password-reset completion form (Phase 16). The single-use, 30-minute token
 * is carried from the URL into the action via a hidden field (never stored or
 * audited); on success every session for the administrator is revoked.
 */
export function ResetPasswordForm({ token }: { token: string }) {
  const [state, formAction, pending] = useActionState(
    completeAdminPasswordReset,
    {} as SecurityFormState,
  );
  const errors = state.fieldErrors ?? {};

  if (state.ok) {
    return (
      <div className="mt-6 space-y-4">
        <p role="status" className="rounded-[var(--radius-blob)] border border-emerald-700/30 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          Password reset. Sign in with your new password.
        </p>
        <Link
          href="/admin/login"
          className="inline-flex w-full items-center justify-center rounded-[var(--radius-blob)] bg-navy-800 px-6 py-3 text-sm font-medium text-paper transition-colors duration-[var(--duration-fast)] hover:bg-navy-700"
        >
          Go to sign in
        </Link>
      </div>
    );
  }

  return (
    <form action={formAction} className="mt-6 space-y-4" noValidate>
      <input type="hidden" name="token" value={token} />
      {state.error && (
        <p role="alert" className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800">
          {state.error}
        </p>
      )}
      <Field
        label="New password"
        htmlFor="complete-newPassword"
        error={errors.newPassword}
        hint="10 to 128 characters. No composition rules."
      >
        <input
          id="complete-newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          className={inputClass(!!errors.newPassword)}
        />
      </Field>
      <Field
        label="Confirm new password"
        htmlFor="complete-confirmPassword"
        error={errors.confirmPassword}
      >
        <input
          id="complete-confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          className={inputClass(!!errors.confirmPassword)}
        />
      </Field>
      <AdminButton type="submit" disabled={pending} className="w-full">
        {pending ? "Resetting…" : "Reset password"}
      </AdminButton>
    </form>
  );
}