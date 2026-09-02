import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { fontVariables } from "@/lib/fonts";
import { siteConfig } from "@/lib/site";

export const metadata: Metadata = {
  metadataBase: new URL(siteConfig.url),
  title: {
    default: siteConfig.name,
    template: `%s | Sure Path Attorneys`,
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  robots: { index: true, follow: true },
  openGraph: {
    siteName: siteConfig.name,
    locale: siteConfig.locale,
    type: "website",
  },
};

/**
 * Root layout: fonts, global styles, language and the outer document shell.
 *
 * Public chrome (header/footer) is provided by the `(public)` route-group
 * layout, while the admin area renders its own dedicated shell. Nothing here
 * imposes public-site chrome on the admin routes.
 */
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${fontVariables} h-full antialiased`}>
      <body>{children}</body>
    </html>
  );
}