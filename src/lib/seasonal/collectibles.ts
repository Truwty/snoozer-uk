import "server-only";

import { cache } from "react";
import { z } from "zod";
import { anonymousClient } from "@/lib/supabase";

export const seasonalCosmeticArchiveSchema = z.array(z.strictObject({
  slug: z.string().regex(/^[a-z][a-z0-9-]{1,63}$/),
  name: z.string().min(1).max(64),
  description: z.string().min(1).max(240),
  iconKey: z.string().regex(/^[a-z][a-z0-9-]{1,63}$/),
  rarity: z.enum(["common","uncommon","rare","epic","legendary","mythic"]),
  eventId: z.enum(["new-year","valentines","halloween","thanksgiving","anniversary","christmas"]),
  releaseYear: z.number().int().min(2026).max(2100),
  collection: z.string().min(1).max(80),
  shopEnabled: z.boolean(),
})).max(360);

export type SeasonalCosmeticArchiveItem = z.infer<typeof seasonalCosmeticArchiveSchema>;

export const getSeasonalCosmeticArchive = cache(async (
  fromYear: number,
  toYear: number,
): Promise<SeasonalCosmeticArchiveItem[]> => {
  if (!Number.isInteger(fromYear) || !Number.isInteger(toYear)
    || fromYear < 2026 || toYear > 2100 || toYear < fromYear || toYear - fromYear > 4) return [];

  const { data, error } = await anonymousClient().rpc("get_seasonal_cosmetic_archive", {
    p_from_year: fromYear,
    p_to_year: toYear,
  });
  if (error) {
    console.error("Seasonal cosmetic archive unavailable:", error.code ?? "unknown");
    return [];
  }
  const parsed = seasonalCosmeticArchiveSchema.safeParse(data);
  if (!parsed.success) {
    console.error("Seasonal cosmetic archive returned an invalid payload.");
    return [];
  }
  return parsed.data;
});
