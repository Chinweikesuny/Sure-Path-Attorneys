import type { ReactNode } from "react";

/**
 * Minimal shell for everything under /admin. Keeps the public website header
 * and footer out of the administration area; the authenticated admin shell
 * lives in the `(protected)` route group.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <div className="flex min-h-dvh flex-col bg-sand text-ink">{children}</div>;
}