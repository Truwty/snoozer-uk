import "server-only";

import { cache } from "react";
import { z } from "zod";
import { canonicalUsername, username } from "@/lib/profile";
import { anonymousClient } from "@/lib/supabase";

export const profileCosmeticSlugs = [
  "rich","vampire","ghost","fairy","mysterious","lucky-number",
  "frame-obsidian","frame-aurora","frame-royal","frame-ember","frame-nebula","frame-prism",
  "background-midnight","background-aurora","background-ember","background-void",
  "name-neon","name-gold","name-frost","name-cyber",
  "effect-stardust","effect-pulse","effect-ethereal",
  "new-year-frame",
  "new-year-avatar",
  "new-year-name",
  "new-year-background",
  "new-year-links",
  "new-year-glow",
  "valentines-frame",
  "valentines-avatar",
  "valentines-name",
  "valentines-background",
  "valentines-links",
  "valentines-glow",
  "halloween-frame",
  "halloween-avatar",
  "halloween-name",
  "halloween-background",
  "halloween-links",
  "halloween-glow",
  "thanksgiving-frame",
  "thanksgiving-avatar",
  "thanksgiving-name",
  "thanksgiving-background",
  "thanksgiving-links",
  "thanksgiving-glow",
  "anniversary-frame",
  "anniversary-avatar",
  "anniversary-name",
  "anniversary-background",
  "anniversary-links",
  "anniversary-glow",
  "christmas-frame",
  "christmas-avatar",
  "christmas-name",
  "christmas-background",
  "christmas-links",
  "christmas-glow"
] as const;

export const profileCosmeticSlots = [
  "avatar", "border", "name", "background", "links", "glow",
] as const;

export const profileCosmeticVariants = [
  "rich-gold","vampire-crimson","ghost-mist","fairy-sparkle","mysterious-veil","lucky-emerald",
  "frame-obsidian","frame-aurora","frame-royal","frame-ember","frame-nebula","frame-prism",
  "background-midnight","background-aurora","background-ember","background-void",
  "name-neon","name-gold","name-frost","name-cyber",
  "effect-stardust","effect-pulse","effect-ethereal",
  "new-year-frame",
  "new-year-avatar",
  "new-year-name",
  "new-year-background",
  "new-year-links",
  "new-year-glow",
  "valentines-frame",
  "valentines-avatar",
  "valentines-name",
  "valentines-background",
  "valentines-links",
  "valentines-glow",
  "halloween-frame",
  "halloween-avatar",
  "halloween-name",
  "halloween-background",
  "halloween-links",
  "halloween-glow",
  "thanksgiving-frame",
  "thanksgiving-avatar",
  "thanksgiving-name",
  "thanksgiving-background",
  "thanksgiving-links",
  "thanksgiving-glow",
  "anniversary-frame",
  "anniversary-avatar",
  "anniversary-name",
  "anniversary-background",
  "anniversary-links",
  "anniversary-glow",
  "christmas-frame",
  "christmas-avatar",
  "christmas-name",
  "christmas-background",
  "christmas-links",
  "christmas-glow"
] as const;

export const publicProfileCosmeticSchema = z.strictObject({
  slug: z.enum(profileCosmeticSlugs),
  slot: z.enum(profileCosmeticSlots),
  variant: z.enum(profileCosmeticVariants),
});

export const publicProfileCosmeticsSchema = z.array(publicProfileCosmeticSchema).max(59);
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
