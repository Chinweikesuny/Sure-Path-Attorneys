"use client";

import { useTranslations } from "next-intl";
import { useLocale } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { locales } from "@/i18n/routing";
import { cn } from "@/lib/cn";

/**
 * Language switcher. Renders all supported locales, keeping the current path
 * intact so a visitor can read the same page in any language. The active
 * locale is marked so assistive tech and screen readers can tell it apart.
 */
export function LocaleSwitcher({ className }: { className?: string }) {
  const t = useTranslations("languages");
  const locale = useLocale();
  const pathname = usePathname();

  return (
    <div
      role="group"
      aria-label={t("label")}
      className={cn("flex items-center gap-1", className)}
    >
      {locales.map((l) => {
        const isActive = l === locale;
        return (
          <Link
            key={l}
            href={pathname}
            locale={l}
            aria-current={isActive ? "true" : undefined}
            className={cn(
              "inline-flex h-8 items-center rounded-full px-3 text-small font-medium transition-colors",
              isActive
                ? "bg-sand text-navy-800"
                : "text-ink-soft hover:bg-sand hover:text-navy-800",
            )}
          >
            {t(l)}
          </Link>
        );
      })}
    </div>
  );
}