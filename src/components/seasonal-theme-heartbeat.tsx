"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { getLondonDateKey } from "@/lib/seasonal-calendar";

/**
 * Keeps the server-resolved seasonal theme current for visitors who leave
 * Snoozer open. It refreshes at London midnight and periodically while visible
 * so Owner campaign date edits and temporary overrides reach existing tabs.
 */
export function SeasonalThemeHeartbeat({ currentLondonDateKey }: { currentLondonDateKey: string }) {
  const router = useRouter();
  const lastDate = useRef(currentLondonDateKey);
  const lastRefreshAt = useRef(0);

  useEffect(() => {
    lastDate.current = currentLondonDateKey;
    lastRefreshAt.current = Date.now();

    const refreshIfNeeded = () => {
      if (document.visibilityState !== "visible") return;

      const currentDate = getLondonDateKey(new Date());
      const dateChanged = currentDate !== lastDate.current;
      const refreshDue = Date.now() - lastRefreshAt.current >= 60_000;
      if (!dateChanged && !refreshDue) return;

      lastDate.current = currentDate;
      lastRefreshAt.current = Date.now();
      router.refresh();
    };

    const interval = window.setInterval(refreshIfNeeded, 15_000);
    document.addEventListener("visibilitychange", refreshIfNeeded);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshIfNeeded);
    };
  }, [currentLondonDateKey, router]);

  return null;
}
