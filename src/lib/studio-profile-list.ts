import { z } from "zod";
import { username } from "@/lib/profile";

/**
 * Public shape returned by the owner-scoped public.list_my_profiles() RPC.
 * The database function derives ownership from snoozer.verified_user(); callers
 * must still validate the result before using IDs in navigation.
 */
export const studioProfileSummary = z.strictObject({
  id: z.uuid(),
  username,
  published: z.boolean(),
});

export const studioProfileList = z.array(studioProfileSummary);

export type StudioProfileSummary = z.infer<typeof studioProfileSummary>;
