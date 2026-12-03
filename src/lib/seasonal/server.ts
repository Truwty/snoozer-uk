import "server-only";

import { cache } from "react";
import { z } from "zod";
import { anonymousClient } from "@/lib/supabase";
import { londonDateKey, type SeasonalCalendarOverride } from "./calendar";

const seasonalCalendarOverrideSchema = z.array(z.strictObject({
  eventId: z.enum(["new-year","valentines","halloween","thanksgiving","anniversary","christmas"]),
  seasonYear: z.number().int().min(2024).max(2100),
  enabled: z.boolean(),
  startDate: z.iso.date(),
  endDate: z.iso.date(),
})).max(36);

export const getSeasonalCalendarOverrides = cache(async (
  fromYear: number,
  toYear: number,
): Promise<SeasonalCalendarOverride[]> => {
  if (!Number.isInteger(fromYear) || !Number.isInteger(toYear)
    || fromYear < 2024 || toYear > 2100 || toYear < fromYear || toYear - fromYear > 4) return [];

  const { data, error } = await anonymousClient().rpc("get_seasonal_event_overrides", {
    p_from_year: fromYear,
    p_to_year: toYear,
  });
  if (error) {
    console.error("Seasonal calendar overrides unavailable:", error.code ?? "unknown");
    return [];
  }
  const parsed = seasonalCalendarOverrideSchema.safeParse(data);
  if (!parsed.success) {
    console.error("Seasonal calendar overrides returned an invalid payload.");
    return [];
  }
  return parsed.data;
});

export async function getSeasonalCalendarOverridesAroundNow() {
  const year = Number(londonDateKey().slice(0,4));
  return getSeasonalCalendarOverrides(year - 1, year + 3);
}
