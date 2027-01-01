"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ACTIVITY_CATEGORIES,
  type ActivityCategory,
  type ActivityDetail,
  type ActivityFeedItem,
} from "@/lib/analytics";
import { formatRelativeTime } from "@/lib/admin/format";
import { cn } from "@/lib/cn";
import { ActivityDetailDrawer } from "./activity-detail-drawer";

export type LiveActivityProps = {
  initialEvents?: ActivityFeedItem[];
  initialGeneratedAt?: string;
  initialOpenId?: string | null;
};

const POLL_MS = 20_000;

const RANGE_OPTIONS = [
  { label: "Today", days: 1 },
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
  { label: "All", days: 0 },
] as const;

function fetchFeedUrl(
  filter: { category: ActivityCategory | ""; actorId: string; action: string; rangeDays: number },
): string {
  const params = new URLSearchParams();
  if (filter.category) params.set("category", filter.category);
  if (filter.actorId) params.set("actor", filter.actorId);
  if (filter.action) params.set("action", filter.action);
  if (filter.rangeDays > 0) params.set("days", String(filter.rangeDays));
  return `/api/admin/analytics/activity?${params}`;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase();
}

export function LiveActivity({
  initialEvents = [],
  initialGeneratedAt,
  initialOpenId,
}: LiveActivityProps) {
  /* â”€â”€ Core state â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  const [displayed, setDisplayed] = useState<ActivityFeedItem[]>(initialEvents);
  const latestRef = useRef<ActivityFeedItem[]>(initialEvents);
  const [newCount, setNewCount] = useState(0);
  const [generatedAt, setGeneratedAt] = useState(initialGeneratedAt ?? new Date().toISOString());
  const [restricted, setRestricted] = useState(false);
  const [pollError, setPollError] = useState(false);

  /* â”€â”€ Filters â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  const [category, setCategory] = useState<ActivityCategory | "">("");
  const [actorId, setActorId] = useState("");
  const [action, setAction] = useState("");
  const [rangeDays, setRangeDays] = useState<number>(30);
  const filterKey = `${category}|${actorId}|${action}|${rangeDays}`;
  const filterKeyRef = useRef(filterKey);

  /* â”€â”€ Filter options â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  const [actorOptions, setActorOptions] = useState<{ id: string; name: string }[]>([]);
  const [actionOptions, setActionOptions] = useState<{ value: string; label: string }[]>([]);

  /* â”€â”€ Detail drawer â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  const [selectedId, setSelectedId] = useState<string | null>(initialOpenId ?? null);
  const [detail, setDetail] = useState<ActivityDetail | null>(null);
  const [detailError, setDetailError] = useState(false);

  /* â”€â”€ Feed loading â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  const loadFeed = useCallback(
    async (opts?: { base?: "keep" | "clear" }) => {
      try {
        const [fCat, fActor, fAction, fDays] = filterKeyRef.current.split("|");
        const url = fetchFeedUrl({
          category: (fCat as ActivityCategory) || "",
          actorId: fActor,
          action: fAction,
          rangeDays: Number(fDays) || 0,
        });
        const res = await fetch(url, { cache: "no-store" });
        if (res.status === 403) {
          setRestricted(true);
          return;
        }
        if (!res.ok) throw new Error(`${res.status}`);
        const json: { items: ActivityFeedItem[]; generatedAt: string } = await res.json();
        const items = json.items;
        const base = latestRef.current;
        const known = new Set(base.map((i) => i.id));
        const fresh = items.filter((i) => !known.has(i.id));
        const merged = [...items, ...base.filter((b) => !items.some((i) => i.id === b.id))];
        latestRef.current = merged;
        if (opts?.base === "keep") {
          if (fresh.length > 0) setNewCount((c) => c + fresh.length);
        } else {
          setDisplayed(merged);
          setNewCount(0);
        }
        setGeneratedAt(json.generatedAt);
        setPollError(false);
      } catch {
        setPollError(true);
      }
    },
    [],
  );

  /* â”€â”€ Poll and filter change â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  useEffect(() => {
    filterKeyRef.current = filterKey;
    const t = setTimeout(() => void loadFeed({ base: "clear" }), 0);
    return () => clearTimeout(t);
  }, [filterKey, loadFeed]);

  useEffect(() => {
    const id = setInterval(() => void loadFeed({ base: "keep" }), POLL_MS);
    return () => clearInterval(id);
  }, [loadFeed]);

  /* â”€â”€ Options (fetched once) â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  useEffect(() => {
    fetch("/api/admin/analytics/activity/options", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return;
        const json: { actors: { id: string; name: string }[]; actions: { value: string; label: string }[] } =
          await res.json();
        setActorOptions(json.actors);
        setActionOptions(json.actions);
      })
      .catch(() => {});
  }, []);

  /* â”€â”€ Detail drawer â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  const openDetail = useCallback(
    async (id: string, opts?: { pushUrl?: boolean }) => {
      try {
        const res = await fetch(`/api/admin/analytics/activity?id=${encodeURIComponent(id)}`, {
          cache: "no-store",
        });
        if (res.status === 403) {
          setRestricted(true);
          return;
        }
        if (res.status === 404) {
          setDetailError(true);
          setSelectedId(id);
          return;
        }
        if (!res.ok) throw new Error(`${res.status}`);
        const json: ActivityDetail = await res.json();
        setDetailError(false);
        setSelectedId(id);
        setDetail(json);
        if (opts?.pushUrl) {
          const url = new URL(window.location.href);
          url.searchParams.set("activity", id);
          window.history.pushState({ activity: id }, "", url.pathname + url.search);
        }
      } catch {
        setDetailError(true);
        setSelectedId(id);
      }
    },
    [],
  );

  const closeDetail = useCallback(() => {
    setSelectedId(null);
    setDetail(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("activity");
    window.history.replaceState({}, "", url.pathname + url.search);
  }, []);

  /* â”€â”€ Filter state resets happen in event handlers, never in effects â”€â”€â”€ */
  const resetFeed = useCallback(() => {
    latestRef.current = [];
    setDisplayed([]);
    setNewCount(0);
    setPollError(false);
    setRestricted(false);
  }, []);

  /* â”€â”€ Deep-linking â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  useEffect(() => {
    if (!initialOpenId) return;
    const t = setTimeout(() => void openDetail(initialOpenId), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onPop = () => {
      const id = new URLSearchParams(window.location.search).get("activity");
      if (id) {
        void openDetail(id);
      } else {
        closeDetail();
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [openDetail, closeDetail]);

  /* â”€â”€ UI helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
  const revealNew = () => {
    setDisplayed(latestRef.current);
    setNewCount(0);
  };

  const hasFilters = category !== "" || actorId !== "" || action !== "";
  const clearFilters = () => {
    resetFeed();
    setCategory("");
    setActorId("");
    setAction("");
    setRangeDays(30);
  };

  return (
    <div className="flex h-full flex-col">
      {/* â”€â”€ Header â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      <div className="mb-3 flex items-center gap-3">
        <span className="relative flex h-2.5 w-2.5 shrink-0">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-gold-500 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-gold-500" />
        </span>
        <p className="text-[11px] uppercase tracking-[var(--tracking-overline)] text-ink-faint">
          Live activity
        </p>
        <p className="ml-auto text-[11px] text-ink-faint">
          Updated{" "}
          {new Date(generatedAt).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
        </p>
      </div>
      <p className="mb-4 text-xs text-ink-faint">
        Interactive administrative history. Every entry is a real audit event â€” click any row for full detail.
      </p>

      {/* â”€â”€ Restricted notice â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {restricted && (
        <div className="mb-4 rounded-[var(--radius-blob)] border border-gold-500/30 bg-gold-500/10 px-4 py-3 text-xs text-gold-600">
          Administrative activity requires elevated access. Contact an administrator if you need to view the audit feed.
        </div>
      )}

      {/* â”€â”€ Filters â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {!restricted && (
        <div className="mb-4 space-y-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              aria-label="Filter by administrator"
              value={actorId}
              onChange={(e) => {
                resetFeed();
                setActorId(e.target.value);
              }}
              className="truncate rounded-[var(--radius-blob)] border border-line bg-sand px-2.5 py-1.5 text-xs text-ink"
            >
              <option value="">All administrators</option>
              {actorOptions.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.name}
                </option>
              ))}
            </select>
            <select
              aria-label="Filter by activity type"
              value={category}
              onChange={(e) => {
                resetFeed();
                setCategory(e.target.value as ActivityCategory | "");
              }}
              className="truncate rounded-[var(--radius-blob)] border border-line bg-sand px-2.5 py-1.5 text-xs text-ink"
            >
              <option value="">All types</option>
              {ACTIVITY_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <select
              aria-label="Filter by action"
              value={action}
              onChange={(e) => {
                resetFeed();
                setAction(e.target.value);
              }}
              className="truncate rounded-[var(--radius-blob)] border border-line bg-sand px-2.5 py-1.5 text-xs text-ink"
            >
              <option value="">All actions</option>
              {actionOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap items-stretch gap-1 rounded-full border border-line bg-sand px-1 py-1">
              {RANGE_OPTIONS.map((opt) => (
                <button
                  key={opt.days}
                  type="button"
                  onClick={() => {
                  resetFeed();
                  setRangeDays(opt.days);
                }}
                  className={cn(
                    "flex-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                    rangeDays === opt.days
                      ? "bg-navy-800 text-paper"
                      : "text-ink-faint hover:text-ink-soft",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-[10px] text-ink-faint underline-offset-2 hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {/* â”€â”€ New-activity pill â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {!restricted && newCount > 0 && (
        <button
          type="button"
          onClick={revealNew}
          className="mb-3 rounded-full border border-gold-500/40 bg-gold-500/10 px-3 py-1.5 text-center text-xs font-medium text-gold-700 transition-colors hover:bg-gold-500/20"
        >
          {newCount} new {newCount === 1 ? "activity" : "activities"} â€” click to reveal
        </button>
      )}

      {pollError && (
        <p className="mb-3 text-xs text-gold-600">Could not refresh activity. Retrying on next poll.</p>
      )}

      {/* â”€â”€ Feed list â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {!restricted && displayed.length === 0 && (
        <div className="flex min-h-[160px] flex-1 items-center justify-center rounded-[var(--radius-blob)] border border-dashed border-line bg-sand/60">
          <p className="text-sm text-ink-faint">
            {hasFilters ? "No activity matches the current filters." : "No administrative activity recorded yet."}
          </p>
        </div>
      )}

      {!restricted && displayed.length > 0 && (
        <ul className="space-y-2 overflow-hidden">
          {displayed.map((item) => {
            const actorName = item.actor?.name;
            const primaryText = item.actor ? item.actor.name : "Public activity";
            const secondaryParts = [item.actionLabel];
            if (item.resource?.name) secondaryParts.push(item.resource.name);
            else if (item.resource) secondaryParts.push(item.resource.typeLabel);
            const secondaryText = secondaryParts.join(": ");

            return (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => void openDetail(item.id, { pushUrl: true })}
                  aria-haspopup="dialog"
                  aria-label={`View activity: ${item.actionLabel}${actorName ? ` by ${actorName}` : ""}`}
                  className="flex w-full items-start gap-3 rounded-[var(--radius-blob)] border border-line bg-sand/50 px-3 py-2.5 text-left transition-colors hover:border-navy-800/30 hover:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy-800"
                >
                  {actorName ? (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-navy-800 text-[10px] font-medium text-paper">
                      {initials(actorName)}
                    </span>
                  ) : (
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sand-deep text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                      P
                    </span>
                  )}

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium text-navy-900">{primaryText}</p>
                    <p className="mt-0.5 truncate text-xs text-ink-soft">{secondaryText}</p>
                  </div>

                  <time
                    className="shrink-0 text-[11px] tabular-nums text-ink-faint"
                    dateTime={item.at}
                    title={item.at}
                  >
                    {formatRelativeTime(item.at)}
                  </time>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {/* â”€â”€ View all â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {!restricted && (
        <Link
          href="/admin/audit"
          className="mt-4 block text-center text-xs font-medium text-ink-faint underline-offset-2 hover:text-navy-800 hover:underline"
        >
          View all activity â†’
        </Link>
      )}

      {/* â”€â”€ Detail drawer â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */}
      {selectedId && detail && (
        <ActivityDetailDrawer detail={detail} open onClose={closeDetail} />
      )}
      {selectedId && !detail && !detailError && !restricted && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/40">
          <p className="rounded-[var(--radius-blob)] border border-line bg-paper px-4 py-2 text-sm text-ink-soft">
            Loading activity detailsâ€¦
          </p>
        </div>
      )}
      {selectedId && !detail && detailError && !restricted && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/40">
          <p className="max-w-sm rounded-[var(--radius-blob)] border border-line bg-paper px-4 py-3 text-sm text-ink-soft">
            Could not load this activity. It may have been removed.
          </p>
        </div>
      )}
    </div>
  );
}

