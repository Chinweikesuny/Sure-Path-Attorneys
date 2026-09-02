import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

/**
 * Bare administrative group layout. Adds nothing but shared no-index metadata;
 * the authentication screens render in `(auth)/layout` and the CMS shell in
 * `(protected)/layout`. Keeping this layout chrome-free avoids either wrapping
 * the other.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}