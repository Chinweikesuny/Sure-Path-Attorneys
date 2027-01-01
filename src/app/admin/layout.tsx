import type { Metadata } from "next";
import type { ReactNode } from "react";
import "../globals.css";
import { fontVariables } from "@/lib/fonts";

export const metadata: Metadata = {
  robots: { index: false, follow: false, nocache: true },
  icons: {
    icon: [{ url: "/logo.png", type: "image/png", sizes: "1254x1254" }],
    apple: [{ url: "/logo.png", sizes: "1254x1254" }],
  },
};

/**
 * Administrative root layout.
 *
 * The admin surface is English-only and deliberately excluded from the public
 * locale routing (there is no `/en/admin`). This file is the admin's own root
 * layout, providing `<html>`/`<body>` and the shared font variables without
 * inheriting any public chrome or the locale provider.
 */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${fontVariables} h-full antialiased`}>
      <body>{children}</body>
    </html>
  );
}