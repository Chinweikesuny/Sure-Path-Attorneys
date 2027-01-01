import type { Metadata } from "next";
import type { ReactNode } from "react";
import "../globals.css";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { hasLocale } from "next-intl";
import { notFound } from "next/navigation";
import { fontVariables, fontVariablesCjk } from "@/lib/fonts";
import { routing } from "@/i18n/routing";
import { getSiteSettings } from "@/lib/site-settings";
import { siteConfig } from "@/lib/site";
import { INDEXABLE_ROBOTS, ogLocaleFor, verificationFromEnv } from "@/lib/seo";

// Marketing routes render site settings live (no static revalidation), so
// admin edits appear on the public site immediately.
export const dynamic = "force-dynamic";

type Props = {
  children: ReactNode;
  params: Promise<{ locale: string }>;
};

/** Pre-render every supported locale at build time. */
export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const settings = await getSiteSettings();
  const t = await getTranslations({ locale });
  const firmName = t("common.surePathAttorneys");

  const languageAlternates = Object.fromEntries(
    routing.locales.map((l) => [l, `/${l}`]),
  ) as Record<string, string> & { "x-default": string };
  languageAlternates["x-default"] = `/${routing.defaultLocale}`;

  return {
    metadataBase: new URL(siteConfig.url),
    title: {
      default: firmName,
      template: `%s | ${firmName}`,
    },
    description: t("seo.homeDescription"),
    applicationName: settings.name,
    icons: {
      icon: [{ url: "/logo.png", type: "image/png", sizes: "1254x1254" }],
      apple: [{ url: "/logo.png", sizes: "1254x1254" }],
    },
    verification: verificationFromEnv(),
    robots: { ...INDEXABLE_ROBOTS },
    alternates: {
      canonical: `/${locale}`,
      languages: languageAlternates,
    },
    openGraph: {
      siteName: settings.name,
      locale: ogLocaleFor(locale),
      type: "website",
      images: [{ url: "/logo.png", width: 1254, height: 1254, alt: settings.name }],
    },
  };
}

/**
 * Public root layout. Owns `<html>`/`<body>`, locale-aware fonts and the
 * next-intl provider. Admin routes render through their own root layout in
 * `admin/layout.tsx`, so nothing here imposes public chrome on `/admin`.
 */
export default async function LocaleLayout({ children, params }: Props) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();

  const messages = await getMessages();
  const fontClasses =
    locale === "zh"
      ? `${fontVariablesCjk} h-full antialiased`
      : `${fontVariables} h-full antialiased`;

  return (
    <html lang={locale} data-locale={locale} className={fontClasses}>
      <body>
        <NextIntlClientProvider messages={messages}>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}