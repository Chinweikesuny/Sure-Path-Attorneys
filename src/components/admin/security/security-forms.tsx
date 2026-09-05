"use client";

import { useActionState } from "react";
import type { SecurityFormState } from "@/lib/admin/security-form";
import {
  changeAdminPassword,
  setAdminPassword,
} from "@/lib/admin/security-actions";
import { Field, inputClass } from "@/components/admin/team/fields";
import { AdminButton } from "@/components/admin/ui/admin-button";

/**
 * Self-service password forms for `/admin/security` (Phase 16).
 *
 * Set — shown when the administrator has no credential yet; no "current
 * password" is required because the caller is already an authenticated,
 * ACTIVE administrator.
 *
 * Change — shown when a credential exists; requires the current password and
 * revokes every other session while keeping the current one.
 */

function ErrorBanner({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-[var(--radius-blob)] border border-red-700/30 bg-red-50 px-4 py-3 text-sm text-red-800">
      {message}
    </p>
  );
}

function SuccessBanner({ message }: { message: string }) {
  return (
    <p role="status" className="rounded-[var(--radius-blob)] border border-emerald-700/30 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
      {message}
    </p>
  );
}

export function SetPasswordForm() {
  const [state, formAction, pending] = useActionState(
    setAdminPassword,
    {} as SecurityFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <ErrorBanner message={state.error} />
      {state.ok && (
        <SuccessBanner
          message="Password set. You can use it from the sign-in page from now on."
        />
      )}
      <Field
        label="New password"
        htmlFor="set-newPassword"
        error={errors.newPassword}
        hint="10 to 128 characters. No composition rules."
      >
        <input
          id="set-newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          className={inputClass(!!errors.newPassword)}
        />
      </Field>
      <Field
        label="Confirm password"
        htmlFor="set-confirmPassword"
        error={errors.confirmPassword}
      >
        <input
          id="set-confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          className={inputClass(!!errors.confirmPassword)}
        />
      </Field>
      <AdminButton type="submit" disabled={pending}>
        {pending ? "Setting…" : "Set password"}
      </AdminButton>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState(
    changeAdminPassword,
    {} as SecurityFormState,
  );
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} className="space-y-4" noValidate>
      <ErrorBanner message={state.error} />
      {state.ok && (
        <SuccessBanner
          message="Password changed. Every other session has been signed out; this session stays open."
        />
      )}
      <Field
        label="Current password"
        htmlFor="change-currentPassword"
        error={errors.currentPassword}
      >
        <input
          id="change-currentPassword"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          className={inputClass(!!errors.currentPassword)}
        />
      </Field>
      <Field
        label="New password"
        htmlFor="change-newPassword"
        error={errors.newPassword}
        hint="10 to 128 characters, and different from your current password."
      >
        <input
          id="change-newPassword"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          className={inputClass(!!errors.newPassword)}
        />
      </Field>
      <Field
        label="Confirm new password"
        htmlFor="change-confirmPassword"
        error={errors.confirmPassword}
      >
        <input
          id="change-confirmPassword"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          required
          className={inputClass(!!errors.confirmPassword)}
        />
      </Field>
      <AdminButton type="submit" disabled={pending}>
        {pending ? "Changing…" : "Change password"}
      </AdminButton>
    </form>
  );
}