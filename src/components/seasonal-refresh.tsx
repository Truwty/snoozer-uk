"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { resolveActiveSeason } from "@/lib/seasonal/calendar";

/**
 * Refreshes the server-rendered root theme shortly after a London-local
 * event boundary. The 60-second poll is deliberately limited to the
 * canonical Snoozer host and performs no network request until the event ID
 * actually changes.
 */
export function SeasonalRefresh({ seasonId }: { seasonId: string }) {
  const router = useRouter();
  const currentSeason = useRef(seasonId);
  const refreshPending = useRef(false);

  useEffect(() => {
    currentSeason.current = seasonId;
    refreshPending.current = false;
  }, [seasonId]);

  useEffect(() => {
    const checkSeason = () => {
      const nextSeason = resolveActiveSeason(new Date())?.id ?? "default";
      if (nextSeason === currentSeason.current || refreshPending.current) return;
      refreshPending.current = true;
      router.refresh();
    };

    const timer = window.setInterval(checkSeason, 60_000);
    return () => window.clearInterval(timer);
  }, [router]);

  return null;
}
