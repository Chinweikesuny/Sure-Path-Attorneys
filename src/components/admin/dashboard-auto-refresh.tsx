"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

const REFRESH_INTERVAL_MS = 20_000;

export function DashboardAutoRefresh() {
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  const refresh = useCallback(() => {
    if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    setRefreshing(true);
    router.refresh();
    timeoutRef.current = window.setTimeout(() => setRefreshing(false), 800);
  }, [router]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const interval = window.setInterval(refreshWhenVisible, REFRESH_INTERVAL_MS);
    document.addEventListener("visibilitychange", refreshWhenVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshWhenVisible);
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    };
  }, [refresh]);

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/50">
      <span className="inline-flex items-center gap-1.5">
        <span
          className={"h-1.5 w-1.5 rounded-full " + (refreshing ? "animate-pulse bg-gold-400" : "bg-emerald-400")}
          aria-hidden="true"
        />
        {refreshing ? "Refreshing data…" : "Live · refreshes every 20s"}
      </span>
      <button
        type="button"
        onClick={refresh}
        className="font-semibold text-[#D4B77F] underline decoration-white/25 underline-offset-2 hover:text-white"
      >
        Refresh now
      </button>
    </div>
  );
}
