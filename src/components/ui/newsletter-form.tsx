"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

/**
 * Frontend-only newsletter subscription form. Validates the email client-side
 * and shows a confirmation state. No backend is wired yet (a later phase adds
 * the subscription store); `onSubscribe` is an optional hook for integrations.
 */
export function NewsletterForm({
  onDark = false,
  className,
}: {
  onDark?: boolean;
  className?: string;
}) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "error" | "done">("idle");

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const valid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    if (!valid) {
      setStatus("error");
      return;
    }
    setStatus("done");
  }

  if (status === "done") {
    return (
      <p
        className={cn(
          "text-small",
          onDark ? "text-gold-300" : "text-gold-600",
          className,
        )}
      >
        Thank you — please check your inbox to confirm your subscription.
      </p>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className={cn("flex flex-col gap-3 sm:flex-row", className)}
    >
      <label htmlFor="newsletter-email" className="sr-only">
        Email address
      </label>
      <input
        id="newsletter-email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value);
          if (status === "error") setStatus("idle");
        }}
        placeholder="Your email address"
        aria-invalid={status === "error"}
        className={cn(
          "w-full rounded-[var(--radius-blob)] border px-4 py-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-gold-500",
          onDark
            ? "border-[var(--color-line-on-dark)] bg-navy-800 text-paper placeholder:text-paper/40"
            : "border-line bg-paper text-ink placeholder:text-ink-faint",
        )}
      />
      <button
        type="submit"
        className={cn(
          "rounded-[var(--radius-blob)] px-6 py-3 text-sm font-medium transition-colors",
          onDark
            ? "bg-gold-500 text-paper hover:bg-gold-600"
            : "bg-navy-800 text-paper hover:bg-navy-700",
        )}
      >
        Subscribe
      </button>
      {status === "error" ? (
        <p className="text-small text-red-600">Please enter a valid email address.</p>
      ) : null}
    </form>
  );
}
