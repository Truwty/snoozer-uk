import { z } from "zod";

export const publicAchievement = z.object({
  slug: z.string().min(2).max(64),
  name: z.string().min(1).max(64),
  description: z.string().min(1).max(240),
  iconKey: z.string().regex(/^[a-z][a-z0-9-]{1,63}$/),
  category: z.enum(["identity", "contribution", "community", "reach", "activity", "growth", "seasonal", "collectible"]),
  rarity: z.enum(["common", "uncommon", "rare", "epic", "legendary", "mythic"]),
  awardedAt: z.string().min(1).max(64),
});

export const publicAchievements = z.array(publicAchievement).max(200);
export type PublicAchievement = z.infer<typeof publicAchievement>;
