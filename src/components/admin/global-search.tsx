"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { AdminSearchGroup, AdminSearchResponse } from "@/lib/admin/search-types";

const RECENT_STORAGE_KEY = "spa.adminRecentSearches.v1";
const MAX_RECENT = 5;

function GroupGlyph({ groupKey }: { groupKey: string }) {
  const common = {
    width: 16,
    height: 16,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.6,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    className: "shrink-0",
  };

  switch (groupKey) {
    case "matters":
      return (
        <svg {...common}>
          <path d="M12 3v18M5 21h14M4 7h16M7 7l-3 6a3.5 3.5 0 0 0 6 0L7 7Zm10 0-3 6a3.5 3.5 0 0 0 6 0l-3-6Z" />
        </svg>
      );
    case "tasks":
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="m8 12 2.5 2.5L16 9" />
        </svg>
      );
    case "diary":
      return (
        <svg {...common}>
          <rect x="3.5" y="5" width="17" height="16" rx="2.5" />
          <path d="M8 3v4M16 3v4M3.5 10h17" />
        </svg>
      );
    case "clients":
    case "team":
      return (
        <svg {...common}>
          <circle cx="9" cy="8" r="3.5" />
          <path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14.5a6.5 6.5 0 0 1 3 5.5" />
        </svg>
      );
    case "courts":
      return (
        <svg {...common}>
          <path d="M3 10h18M5 10v8m4-8v8m6-8v8m4-8v8M3 18h18M12 3 3 7h18l-9-4Z" />
        </svg>
      );
    case "staff":
    case "applications":
      return (
        <svg {...common}>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20a7 7 0 0 1 14 0" />
        </svg>
      );
    case "documents":
    case "reports":
      return (
        <svg {...common}>
          <path d="M6 3h8l4 4v14H6V3Z" />
          <path d="M14 3v4h4M9 12h6M9 16h4" />
        </svg>
      );
    case "enquiries":
    case "newsletter":
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="m3 7 9 6 9-6" />
        </svg>
      );
    case "media":
      return (
        <svg {...common}>
          <rect x="3.5" y="4" width="17" height="16" rx="2" />
          <circle cx="9" cy="9.5" r="1.5" />
          <path d="m4 17 5-4 4 3 3-2 4 3" />
        </svg>
      );
    case "categories":
    case "tags":
      return (
        <svg {...common}>
          <path d="M3 11V4h7l10 10-7 7L3 11Z" />
          <circle cx="7.5" cy="7.5" r="1" />
        </svg>
      );
    case "admins":
      return (
        <svg {...common}>
          <path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6l-8-3Z" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
      );
  }
}

export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<AdminSearchGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);

  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  function openPanel() {
    restoreFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    try {
      const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setRecent(parsed.filter((item): item is string => typeof item === "string").slice(0, MAX_RECENT));
        }
      }
    } catch {
      // Ignore storage errors in restricted browsers.
    }
    setActiveIndex(0);
    setOpen(true);
  }

  function closePanel() {
    setOpen(false);
    const target = restoreFocusRef.current ?? triggerRef.current;
    if (target) {
      window.setTimeout(() => target.focus(), 0);
    }
  }

  function rememberSearch(term: string) {
    const clean = term.trim();
    if (clean.length < 2) return;
    const next = [clean, ...recent.filter((entry) => entry.toLowerCase() !== clean.toLowerCase())].slice(
      0,
      MAX_RECENT,
    );
    setRecent(next);
    try {
      window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors.
    }
  }

  useEffect(() => {
    function onGlobalKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (open) closePanel();
        else openPanel();
      }
    }
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  });

  useEffect(() => {
    if (!open) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusFrame = window.requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });

    function onModalKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key === "Tab" && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled])',
          ),
        ).filter((el) => el.offsetParent !== null);
        if (!focusables.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    window.addEventListener("keydown", onModalKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.cancelAnimationFrame(focusFrame);
      window.removeEventListener("keydown", onModalKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const trimmed = query.trim();
    const delay = trimmed.length >= 2 ? 220 : 40;

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError(false);
      try {
        const response = await fetch(`/api/admin/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error(`Search failed (${response.status})`);
        const data = (await response.json()) as AdminSearchResponse;
        setGroups(data.groups);
        setActiveIndex(0);
      } catch (fetchError) {
        if ((fetchError as Error).name !== "AbortError") {
          setError(true);
          setGroups([]);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, open]);

  const trimmedQuery = query.trim();
  let runningIndex = 0;
  const indexedGroups = groups.map((group) => {
    const startIndex = runningIndex;
    runningIndex += group.items.length;
    return { ...group, startIndex };
  });
  const flatItems = groups.flatMap((group) => group.items);

  function scrollToActive(index: number) {
    window.requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector(`[data-search-index="${index}"]`)
        ?.scrollIntoView({ block: "nearest" });
    });
  }

  function goToItem(itemIndex: number) {
    const item = flatItems[itemIndex];
    if (!item) return;
    rememberSearch(query);
    closePanel();
    router.push(item.href);
  }

  function onInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!flatItems.length) return;
      const next = (activeIndex + 1) % flatItems.length;
      setActiveIndex(next);
      scrollToActive(next);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (!flatItems.length) return;
      const next = (activeIndex - 1 + flatItems.length) % flatItems.length;
      setActiveIndex(next);
      scrollToActive(next);
    } else if (event.key === "Enter") {
      if (flatItems[activeIndex]) {
        event.preventDefault();
        goToItem(activeIndex);
      }
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={openPanel}
        aria-label="Search admin workspace"
        title="Search cases, tasks, content and pages (Ctrl+K)"
        className="flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-[var(--radius-blob)] border border-line bg-sand/60 text-ink-soft transition-colors hover:border-gold-500/60 hover:bg-paper hover:text-navy-800 sm:w-full sm:justify-start sm:px-3.5"
      >
        <svg
          width="17"
          height="17"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          aria-hidden="true"
          className="shrink-0"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" strokeLinecap="round" />
        </svg>
        <span className="hidden min-w-0 flex-1 truncate text-left text-sm text-ink-faint sm:block">
          Search cases, tasks, content…
        </span>
        <kbd className="hidden shrink-0 rounded border border-line bg-paper px-1.5 py-0.5 font-sans text-[11px] font-medium text-ink-faint md:inline-block">
          Ctrl K
        </kbd>
      </button>

      {open && typeof document !== "undefined" && createPortal(
        <div
          className="fixed inset-0 z-[60] flex items-start justify-center bg-navy-950/45 px-3 pt-[8vh] pb-6 backdrop-blur-[2px] sm:px-6 sm:pt-[10vh]"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) closePanel();
          }}
        >
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label="Global admin search"
            className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-line bg-paper shadow-2xl"
          >
            <div className="flex items-center gap-3 border-b border-line px-4 py-3.5 sm:px-5">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                aria-hidden="true"
                className="shrink-0 text-gold-600"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" strokeLinecap="round" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={onInputKeyDown}
                placeholder="Search cases, suit numbers, tasks, diary, clients, articles…"
                autoComplete="off"
                spellCheck={false}
                aria-label="Search admin workspace"
                aria-controls="admin-global-search-results"
                aria-activedescendant={
                  flatItems[activeIndex] ? `admin-search-item-${activeIndex}` : undefined
                }
                className="min-w-0 flex-1 bg-transparent text-sm text-ink outline-none placeholder:text-ink-faint sm:text-base"
              />
              {loading && (
                <span
                  aria-label="Searching"
                  className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-line border-t-gold-500"
                />
              )}
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  className="shrink-0 rounded px-1.5 py-1 text-xs font-medium text-ink-faint hover:bg-sand hover:text-navy-800"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={closePanel}
                aria-label="Close search"
                className="shrink-0 rounded border border-line px-2 py-1 text-xs font-medium text-ink-soft transition-colors hover:border-navy-800 hover:text-navy-800"
              >
                Esc
              </button>
            </div>

            <div id="admin-global-search-results" className="flex-1 overflow-y-auto overscroll-contain p-2 sm:p-3">
              {trimmedQuery.length < 2 && recent.length > 0 && (
                <div className="mb-2 border-b border-line px-2 pb-3 pt-1">
                  <p className="mb-2 text-[11px] font-semibold tracking-wider text-ink-faint uppercase">
                    Recent searches
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {recent.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => {
                          setQuery(term);
                          setActiveIndex(0);
                          inputRef.current?.focus();
                        }}
                        className="rounded-full border border-line bg-sand/60 px-3 py-1 text-xs text-ink-soft transition-colors hover:border-gold-500/60 hover:text-navy-800"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {error ? (
                <div className="px-4 py-10 text-center">
                  <p className="text-sm font-medium text-navy-900">Search could not be completed</p>
                  <p className="mt-1 text-xs text-ink-faint">
                    Check your connection and try again in a moment.
                  </p>
                </div>
              ) : !loading && trimmedQuery.length >= 2 && indexedGroups.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <p className="text-sm font-medium text-navy-900">
                    No accessible results for &ldquo;{trimmedQuery}&rdquo;
                  </p>
                  <p className="mx-auto mt-1.5 max-w-md text-xs leading-relaxed text-ink-faint">
                    Try a matter number, party name, task title, client, or email address. Records
                    outside your role permissions are not shown.
                  </p>
                </div>
              ) : (
                indexedGroups.map((group) => (
                  <section key={group.key} className="mb-2 last:mb-0">
                    <div className="flex items-center justify-between gap-2 px-2.5 pt-2 pb-1.5">
                      <h3 className="text-[11px] font-semibold tracking-wider text-ink-faint uppercase">
                        {group.label}
                      </h3>
                      {group.href && (
                        <Link
                          href={group.href}
                          onClick={() => {
                            rememberSearch(query);
                            closePanel();
                          }}
                          className="text-xs font-medium text-gold-700 hover:underline"
                        >
                          View all →
                        </Link>
                      )}
                    </div>
                    <ul className="space-y-0.5">
                      {group.items.map((item, itemOffset) => {
                        const itemIndex = group.startIndex + itemOffset;
                        const active = itemIndex === activeIndex;
                        return (
                          <li key={item.id}>
                            <Link
                              id={`admin-search-item-${itemIndex}`}
                              data-search-index={itemIndex}
                              href={item.href}
                              onMouseEnter={() => setActiveIndex(itemIndex)}
                              onClick={() => {
                                rememberSearch(query);
                                closePanel();
                              }}
                              className={`flex items-start gap-3 rounded-lg px-2.5 py-2.5 transition-colors ${
                                active
                                  ? "bg-sand ring-1 ring-gold-500/40"
                                  : "hover:bg-sand/60"
                              }`}
                            >
                              <span
                                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                                  active
                                    ? "border-gold-500/40 bg-paper text-gold-700"
                                    : "border-line bg-sand/70 text-ink-soft"
                                }`}
                              >
                                <GroupGlyph groupKey={group.key} />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                  <span className="truncate text-sm font-medium text-navy-900">
                                    {item.title}
                                  </span>
                                  {item.badge && (
                                    <span className="shrink-0 rounded-full bg-navy-900/5 px-2 py-0.5 text-[10px] font-medium text-ink-soft">
                                      {item.badge}
                                    </span>
                                  )}
                                </span>
                                {item.subtitle && (
                                  <span className="mt-0.5 block truncate text-xs text-ink-faint">
                                    {item.subtitle}
                                  </span>
                                )}
                              </span>
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))
              )}

              {!error && trimmedQuery.length < 2 && (
                <p className="border-t border-line px-3 pt-3 pb-1 text-xs text-ink-faint">
                  Type at least 2 characters to search matters, tasks, court diary, clients, staff,
                  documents, and website content.
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-sand/50 px-4 py-2.5 text-[11px] text-ink-faint">
              <span className="flex items-center gap-3">
                <span>
                  <kbd className="font-semibold text-ink-soft">↑↓</kbd> navigate
                </span>
                <span>
                  <kbd className="font-semibold text-ink-soft">Enter</kbd> open
                </span>
                <span>
                  <kbd className="font-semibold text-ink-soft">Esc</kbd> close
                </span>
              </span>
              <span>Results are filtered to your role permissions</span>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
