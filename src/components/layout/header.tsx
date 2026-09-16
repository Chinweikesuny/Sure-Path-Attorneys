"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { nav } from "@/lib/site";
import { Brand } from "./brand";
import { LocaleSwitcher } from "./locale-switcher";
import { Button } from "@/components/ui/button";

/**
 * Sticky public header. Desktop shows the top-level navigation; the
 * "Insights" item expands a lightweight mega-menu. On small screens a
 * keyboard-accessible mobile menu replaces the nav.
 *
 * Display strings (firm name, working hours) come from the settings loader via
 * the public layout; the navigation structure stays static and its labels are
 * resolved from the active locale's catalog.
 */
export function Header({ name, businessHours, logoSrc }: { name: string; businessHours: string; logoSrc?: string }) {
  const tNav = useTranslations("nav");
  const tHeader = useTranslations("header");
  const tCommon = useTranslations("common");
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [openItem, setOpenItem] = useState<number | null>(null);
  const pathname = usePathname();
  const mobileRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lock body scroll while the mobile menu is open. The menu is closed by the
  // navigation link handlers (onClick) rather than a route-change effect.
  useEffect(() => {
    if (!menuOpen) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  // Move focus into the mobile panel when it opens and restore it to the
  // toggle when it closes, so keyboard and screen-reader users always know
  // where they are. Tabbing is trapped within the panel while it is open.
  useEffect(() => {
    if (!menuOpen) return;
    const panel = mobileRef.current;
    const focusables = panel?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
    const first = focusables?.[0];
    if (first) first.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !panel) return;
      const items = Array.from(
        panel.querySelectorAll<HTMLElement>("a[href], button:not([disabled])"),
      );
      if (items.length === 0) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstEl) {
        e.preventDefault();
        lastEl.focus();
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault();
        firstEl.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const toggle = toggleRef.current;
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (menuOpen) toggle?.focus();
    };
  }, [menuOpen]);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 w-full border-b bg-paper/95 backdrop-blur transition-shadow",
        scrolled ? "border-line shadow-[0_1px_0_0_var(--color-line)]" : "border-transparent",
      )}
    >
      <div className="mx-auto flex h-16 w-full max-w-[var(--container-width)] items-center justify-between px-[var(--gutter)] md:h-20">
        <Brand name={name} logoSrc={logoSrc} />

        {/* Desktop navigation */}
        <nav aria-label={tHeader("mainNav")} className="hidden lg:block">
          <ul className="flex items-center gap-7">
            {nav.map((item, index) => {
              const isActivePath = (href: string) =>
                pathname === href || pathname.startsWith(`${href}/`);
              const active =
                isActivePath(item.href) ||
                (item.children?.some((child) => isActivePath(child.href)) ?? false);
              return (
                <li
                  key={item.href}
                  className="relative"
                  onMouseEnter={() => item.children && setOpenItem(index)}
                  onMouseLeave={() => item.children && setOpenItem(null)}
                >
                  <Link
                    href={item.href}
                    aria-haspopup={item.children ? "true" : undefined}
                    aria-expanded={item.children ? openItem === index : undefined}
                    onFocus={() => item.children && setOpenItem(index)}
                    onBlur={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpenItem(null);
                    }}
                    className={cn(
                      "relative inline-block py-2 text-[0.9375rem] font-medium transition-colors",
                      active ? "text-navy-800" : "text-ink-soft hover:text-navy-800",
                    )}
                  >
                    {tNav(item.labelKey)}
                    <span
                      aria-hidden="true"
                      className={cn(
                        "absolute -bottom-0 left-0 h-px bg-gold-500 transition-all duration-[var(--duration-base)]",
                        active ? "w-full" : "w-0",
                      )}
                    />
                  </Link>

                  {/* Mega-menu for items with children (Insights) */}
                  {item.children ? (
                    <div
                      className={cn(
                        "absolute left-1/2 top-full z-50 w-80 -translate-x-1/2 pt-4",
                        openItem === index ? "block" : "hidden",
                      )}
                    >
                      <div className="border border-line bg-paper p-2 shadow-[0_24px_60px_-30px_rgba(8,24,64,0.35)]">
                        <ul className="flex flex-col">
                          {item.children.map((child) => (
                            <li key={child.href}>
                              <Link
                                href={child.href}
                                onFocus={() => setOpenItem(index)}
                                className="group flex flex-col gap-1 rounded-[var(--radius-blob)] px-4 py-3 transition-colors hover:bg-sand"
                              >
                                <span className="font-medium text-navy-800 group-hover:text-navy-700">
                                  {tNav(child.labelKey)}
                                </span>
                                {child.descriptionKey ? (
                                  <span className="text-small text-ink-faint">
                                    {tNav(child.descriptionKey)}
                                  </span>
                                ) : null}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="hidden items-center gap-4 lg:flex">
          <LocaleSwitcher />
          <Button href="/contact" variant="solid" size="sm">
            {tCommon("contactUs")}
          </Button>
        </div>

        {/* Mobile toggle */}
        <button
          type="button"
          ref={toggleRef}
          onClick={() => setMenuOpen((v) => !v)}
          aria-expanded={menuOpen}
          aria-controls="mobile-nav"
          aria-label={menuOpen ? tHeader("mobileMenuClose") : tHeader("mobileMenuOpen")}
          className="inline-flex h-10 w-10 items-center justify-center text-navy-800 lg:hidden"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
            {menuOpen ? (
              <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
            ) : (
              <path d="M3 6h18M3 12h18M3 18h18" strokeLinecap="round" />
            )}
          </svg>
        </button>
      </div>

      {/* Mobile navigation panel */}
      {menuOpen && (
        <div ref={mobileRef} id="mobile-nav" className="lg:hidden">
          <div className="max-h-[calc(100vh-4rem)] overflow-y-auto border-t border-line bg-paper px-[var(--gutter)] py-6">
            <nav aria-label={tHeader("mobileNav")}>
              <ul className="flex flex-col divide-y divide-line">
                {nav.map((item) => (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={() => setMenuOpen(false)}
                      className="block py-4 font-serif text-xl text-navy-900"
                    >
                      {tNav(item.labelKey)}
                    </Link>
                    {item.children ? (
                      <ul className="pb-4">
                        {item.children.map((child) => (
                          <li key={child.href}>
                            <Link
                              href={child.href}
                              onClick={() => setMenuOpen(false)}
                              className="block py-2 pl-2 text-[0.9375rem] text-ink-soft"
                            >
                              {tNav(child.labelKey)}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    ) : null}
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-col gap-4">
                <LocaleSwitcher className="justify-center" />
                <Button href="/contact" variant="solid" className="w-full" onClick={() => setMenuOpen(false)}>
                  {tCommon("contactUs")}
                </Button>
              </div>
            </nav>
            <p className="mt-8 text-small text-ink-faint">{businessHours}</p>
          </div>
        </div>
      )}
    </header>
  );
}