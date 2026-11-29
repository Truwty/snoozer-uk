import "server-only";

import { z } from "zod";
import { anonymousClient } from "@/lib/supabase";

const launchOfferStatusSchema = z.strictObject({
  total: z.number().int().positive(),
  claimed: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
  active: z.boolean(),
});

export type LaunchOfferStatus = z.infer<typeof launchOfferStatusSchema>;

export async function getLaunchOfferStatus(): Promise<LaunchOfferStatus | null> {
  try {
    const { data, error } = await anonymousClient().rpc("get_launch_offer_status");
    if (error) return null;
    const parsed = launchOfferStatusSchema.safeParse(data);
    if (!parsed.success || parsed.data.remaining > parsed.data.total
      || parsed.data.claimed + parsed.data.remaining !== parsed.data.total
      || parsed.data.active !== (parsed.data.remaining > 0)) return null;
    return parsed.data;
  } catch {
    // A temporary database/API issue should never prevent account creation.
    return null;
  }
}
