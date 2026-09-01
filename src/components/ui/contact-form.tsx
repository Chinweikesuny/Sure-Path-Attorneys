"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";

type Status = "idle" | "error" | "done";

const fieldClasses =
  "w-full rounded-[var(--radius-blob)] border border-line bg-paper px-4 py-3 text-sm text-ink placeholder:text-ink-faint outline-none transition-colors focus-visible:ring-2 focus-visible:ring-gold-500";

/**
 * Frontend-only contact form. Validates required fields client-side and shows
 * a confirmation state. No backend is wired yet (a later phase adds the
 * message store and delivery); values are not transmitted anywhere.
 */
export function ContactForm({ className }: { className?: string }) {
  const [values, setValues] = useState({ name: "", email: "", message: "" });
  const [status, setStatus] = useState<Status>("idle");

  if (status === "done") {
    return (
      <p
        className={cn(
          "rounded-[var(--radius-blob)] border border-gold-500/40 bg-gold-500/10 p-5 text-[0.9375rem] text-gold-600",
          className,
        )}
      >
        Thank you — your message has been received. A member of the firm will
        be in touch. (This form is not yet connected; please use the contact
        details on this page in the meantime.)
      </p>
    );
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const valid =
      values.name.trim().length > 0 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()) &&
      values.message.trim().length > 0;
    if (!valid) {
      setStatus("error");
      return;
    }
    setStatus("done");
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className={cn("flex flex-col gap-5", className)}
    >
      <div>
        <label htmlFor="contact-name" className="mb-2 block text-small font-medium text-navy-900">
          Name
        </label>
        <input
          id="contact-name"
          type="text"
          autoComplete="name"
          value={values.name}
          onChange={(e) => {
            setValues((v) => ({ ...v, name: e.target.value }));
            if (status === "error") setStatus("idle");
          }}
          placeholder="Your full name"
          aria-invalid={status === "error" && values.name.trim().length === 0}
          className={fieldClasses}
        />
        {status === "error" && values.name.trim().length === 0 ? (
          <p className="mt-1 text-small text-red-600">Please provide your name.</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="contact-email" className="mb-2 block text-small font-medium text-navy-900">
          Email
        </label>
        <input
          id="contact-email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={(e) => {
            setValues((v) => ({ ...v, email: e.target.value }));
            if (status === "error") setStatus("idle");
          }}
          placeholder="you@example.com"
          aria-invalid={status === "error" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())}
          className={fieldClasses}
        />
        {status === "error" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()) ? (
          <p className="mt-1 text-small text-red-600">Please enter a valid email address.</p>
        ) : null}
      </div>

      <div>
        <label htmlFor="contact-message" className="mb-2 block text-small font-medium text-navy-900">
          Message
        </label>
        <textarea
          id="contact-message"
          rows={6}
          value={values.message}
          onChange={(e) => {
            setValues((v) => ({ ...v, message: e.target.value }));
            if (status === "error") setStatus("idle");
          }}
          placeholder="How can we help?"
          aria-invalid={status === "error" && values.message.trim().length === 0}
          className={cn(fieldClasses, "resize-y")}
        />
        {status === "error" && values.message.trim().length === 0 ? (
          <p className="mt-1 text-small text-red-600">Please include a short message.</p>
        ) : null}
      </div>

      <button
        type="submit"
        className="inline-flex items-center justify-center gap-2 rounded-[var(--radius-blob)] bg-navy-800 px-6 py-3 text-[0.9375rem] font-medium tracking-wide text-paper transition-colors hover:bg-navy-700"
      >
        Send message
      </button>
    </form>
  );
}
