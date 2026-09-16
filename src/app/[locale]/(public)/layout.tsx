import type { ReactNode } from "react";
import { SkipLink } from "@/components/layout/skip-link";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { getSiteSettings } from "@/lib/site-settings";

// Marketing routes render site settings live (no static revalidation), so
// admin edits appear on the public site immediately.
export const dynamic = "force-dynamic";

/**
 * Public website chrome. Every non-admin page renders inside this layout so it
 * inherits the site header and footer.
 */
export default async function PublicLayout({ children }: { children: ReactNode }) {
  const settings = await getSiteSettings();
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <Header name={settings.name} businessHours={settings.businessHours} logoSrc={settings.logo.src} />
      <main id="main-content" className="flex-1">
        {children}
      </main>
      <Footer />
    </div>
  );
}