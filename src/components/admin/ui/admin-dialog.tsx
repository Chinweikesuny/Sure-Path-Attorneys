"use client";

import { useEffect, useRef, type ReactNode } from "react";

type AdminDialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  /** Footer actions (buttons). */
  footer?: ReactNode;
};

/**
 * Accessible modal dialog: focus trap, Escape-to-close and an aria-modal
 * landmark. Used for editors and confirmations in the CMS modules.
 */
export function AdminDialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: AdminDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const previouslyFocused = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previouslyFocused.current = document.activeElement as HTMLElement | null;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusables = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    // Focus the panel start shortly after mount.
    const raf = window.requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        )
        ?.focus();
    });
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.cancelAnimationFrame(raf);
      previouslyFocused.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-dialog-title"
      aria-describedby={description ? "admin-dialog-desc" : undefined}
    >
      <div
        className="absolute inset-0 bg-navy-950/60"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        ref={panelRef}
        className="relative flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col overflow-hidden rounded-[var(--radius-blob)] border border-line bg-paper p-6 shadow-[0_24px_60px_-30px_rgba(4,13,32,0.5)]"
      >
        <div className="flex shrink-0 items-start justify-between gap-4">
          <div>
            <h2 id="admin-dialog-title" className="font-serif text-xl text-navy-900">
              {title}
            </h2>
            {description && (
              <p id="admin-dialog-desc" className="mt-1.5 text-sm text-ink-soft">
                {description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="-m-1 flex h-8 w-8 shrink-0 items-center justify-center text-ink-faint transition-colors hover:text-navy-800"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {children && (
          <div className="mt-5 min-h-0 flex-1 overflow-y-auto pr-1 text-sm text-ink-soft">
            {children}
          </div>
        )}
        {footer && <div className="mt-5 flex shrink-0 justify-end gap-3">{footer}</div>}
      </div>
    </div>
  );
}