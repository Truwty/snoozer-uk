"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  resolveActiveSeason,
  type SeasonalCalendarOverride,
} from "@/lib/seasonal/calendar";

/**
 * Refreshes the server-rendered root shortly after a London-local event
 * boundary. The 60-second check is local-only; a router refresh happens only
 * when the active event ID actually changes.
 */
export function SeasonalRefresh({
  seasonId,
  overrides,
}: {
  seasonId: string;
  overrides: SeasonalCalendarOverride[];
}) {
  const router = useRouter();
  const currentSeason = useRef(seasonId);
  const refreshPending = useRef(false);

  useEffect(() => {
    currentSeason.current = seasonId;
    refreshPending.current = false;
  }, [seasonId]);

  useEffect(() => {
    const checkSeason = () => {
      const nextSeason = resolveActiveSeason(new Date(), overrides)?.id ?? "default";
      if (nextSeason === currentSeason.current || refreshPending.current) return;
      refreshPending.current = true;
      router.refresh();
    };

    const timer = window.setInterval(checkSeason, 60_000);
    return () => window.clearInterval(timer);
  }, [router, overrides]);

  return null;
}
