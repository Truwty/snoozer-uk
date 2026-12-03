import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Evaluates a registered feature for the authenticated account in the
 * supplied session client. Unknown flags and failed evaluations fail closed.
 */
export async function isSnoozerFeatureEnabled(client: SupabaseClient, featureKey: string): Promise<boolean> {
  if (!/^[a-z][a-z0-9_]{2,79}$/.test(featureKey)) return false;
  const { data, error } = await client.rpc("snoozer_feature_enabled", { p_key: featureKey });
  return !error && data === true;
}
