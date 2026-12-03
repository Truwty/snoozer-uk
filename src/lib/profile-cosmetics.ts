import "server-only";

import { cache } from "react";
import { z } from "zod";
import { canonicalUsername, username } from "@/lib/profile";
import { anonymousClient } from "@/lib/supabase";

export const profileCosmeticSlugs = [
  "rich", "vampire", "ghost", "fairy", "mysterious", "lucky-number", "frame-obsidian", "frame-aurora", "frame-royal", "frame-ember", "frame-nebula", "frame-prism", "background-midnight", "background-aurora", "background-ember", "background-void", "name-neon", "name-gold", "name-frost", "name-cyber", "effect-stardust", "effect-pulse", "effect-ethereal"
] as const;

export const profileCosmeticSlots = [
  "avatar", "border", "name", "background", "links", "glow",
] as const;

export const profileCosmeticVariants = [
  "rich-gold", "vampire-crimson", "ghost-mist", "fairy-sparkle", "mysterious-veil", "lucky-emerald", "frame-obsidian", "frame-aurora", "frame-royal", "frame-ember", "frame-nebula", "frame-prism", "background-midnight", "background-aurora", "background-ember", "background-void", "name-neon", "name-gold", "name-frost", "name-cyber", "effect-stardust", "effect-pulse", "effect-ethereal"
] as const;

export const publicProfileCosmeticSchema = z.strictObject({
  slug: z.enum(profileCosmeticSlugs),
  slot: z.enum(profileCosmeticSlots),
  variant: z.enum(profileCosmeticVariants),
});

export const publicProfileCosmeticsSchema = z.array(publicProfileCosmeticSchema).max(23);
export type PublicProfileCosmetic = z.infer<typeof publicProfileCosmeticSchema>;

export const readPublicProfileCosmetics = cache(async (name: string): Promise<PublicProfileCosmetic[]> => {
  const canonical = canonicalUsername(name);
  if (!username.safeParse(canonical).success) return [];

  const { data, error } = await anonymousClient().rpc("get_published_profile_cosmetics", {
    p_username: canonical,
  });
  if (error) {
    console.error("Public profile cosmetics unavailable:", error.code ?? "unknown");
    return [];
  }

  const parsed = publicProfileCosmeticsSchema.safeParse(data);
  if (!parsed.success) {
    console.error("Public profile cosmetics returned an invalid payload.");
    return [];
  }
  return parsed.data;
});
