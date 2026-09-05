"use client";

import { useActionState } from "react";
import type { SecurityFormState } from "@/lib/admin/security-form";
import { requestAdminPasswordReset } from "@/lib/admin/security-actions";
import { Field, inputClass } from "@/components/admin/team/fields";
import { AdminButton } from "@/components/admin/ui/admin-button";

/**
 * Forgot-password request form (Phase 16). Unauthenticated and
 * anti-enumeration: the same neutral message is shown whether or not the
 * address belongs to an administrator.
 */
export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(
    requestAdminPasswordReset,
    {} as SecurityFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="mt-6 space-y-4" noValidate>
      {state.ok && state.message ? (
        <p role="status" className="rounded-[var(--radius-blob)] border border-line bg-sand px-4 py-3 text-sm text-ink-soft">
          {state.message}
        </p>
      ) : (
        <>
          {state.error && (
            <p role="alert" className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800">
              {state.error}
            </p>
          )}
          <Field
            label="Administrator email"
            htmlFor="reset-email"
            error={errors.email}
            hint="The reset link is sent only to administrator addresses and expires in 30 minutes."
          >
            <input
              id="reset-email"
              name="email"
              type="email"
              autoComplete="username"
              required
              className={inputClass(!!errors.email)}
            />
          </Field>
          <AdminButton type="submit" disabled={pending} className="w-full">
            {pending ? "Sending…" : "Send reset email"}
          </AdminButton>
        </>
      )}
    </form>
  );
}