import "server-only";

import { unstable_cache } from "next/cache";
import { anonymousClient } from "@/lib/supabase";

/**
 * The seasonal override is global configuration, not request-specific data.
 * Cache it briefly so a slow Supabase RPC does not hold up every page render.
 * The seasonal heartbeat refreshes open tabs regularly, and the short TTL
 * keeps Owner date/override edits visible without a per-request database call.
 */
export const getCachedActiveSeasonalThemeConfig = unstable_cache(
  async () => {
    const { data, error } = await anonymousClient().rpc("get_active_seasonal_theme");
    if (error) throw new Error("Seasonal theme configuration could not be loaded.");
    return data;
  },
  ["snoozer-active-seasonal-theme-rpc-v1"],
  { revalidate: 30 },
);
