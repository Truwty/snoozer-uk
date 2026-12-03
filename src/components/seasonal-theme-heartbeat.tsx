"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { getLondonDateKey } from "@/lib/seasonal-calendar";

/**
 * Root-level date watcher. A visitor who leaves Snoozer open across a London
 * midnight receives the newly resolved server theme without needing to
 * navigate or reload manually.
 */
export function SeasonalThemeHeartbeat({ currentLondonDateKey }: { currentLondonDateKey: string }) {
  const router = useRouter();
  const lastDate = useRef(currentLondonDateKey);

  useEffect(() => {
    lastDate.current = currentLondonDateKey;

    const refreshIfDateChanged = () => {
      const current = getLondonDateKey(new Date());
      if (current === lastDate.current) return;
      lastDate.current = current;
      router.refresh();
    };

    const interval = window.setInterval(refreshIfDateChanged, 30_000);
    document.addEventListener("visibilitychange", refreshIfDateChanged);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", refreshIfDateChanged);
    };
  }, [currentLondonDateKey, router]);

  return null;
}
