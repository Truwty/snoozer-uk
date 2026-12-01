import { z } from "zod";

const achievementCategory = z.enum([
  "identity", "contribution", "community", "reach", "activity", "growth", "seasonal", "collectible",
]);
const achievementRarity = z.enum(["common", "uncommon", "rare", "epic", "legendary", "mythic"]);

export const publicAchievement = z.object({
  slug: z.string().min(2).max(64),
  name: z.string().min(1).max(64),
  description: z.string().min(1).max(240),
  iconKey: z.string().regex(/^[a-z][a-z0-9-]{1,63}$/),
  category: achievementCategory,
  rarity: achievementRarity,
  awardedAt: z.string().min(1).max(64),
});

export const publicAchievements = z.array(publicAchievement).max(200);

export const achievementCatalogueEntry = z.object({
  slug: z.string().min(2).max(64),
  name: z.string().min(1).max(64),
  description: z.string().min(1).max(240),
  iconKey: z.string().regex(/^[a-z][a-z0-9-]{1,63}$/),
  category: achievementCategory,
  rarity: achievementRarity,
  awardMode: z.enum(["automatic", "manual", "event", "cosmetic"]),
  isShopItem: z.boolean(),
  shopEnabled: z.boolean(),
  target: z.number().int().positive().nullable(),
  progress: z.number().int().nonnegative(),
  state: z.enum(["locked", "in_progress", "earned", "revoked"]),
  earnedAt: z.string().nullable(),
  awardSource: z.enum(["automatic", "owner", "event", "shop", "legacy"]).nullable().optional(),
});

const achievementAward = z.object({
  id: z.string().uuid(),
  slug: z.string().min(2).max(64),
  awardedAt: z.string().min(1).max(64),
  source: z.string().min(1).max(32),
  reason: z.string().nullable(),
  isPublic: z.boolean(),
});

const achievementSubject = z.object({
  catalogue: z.array(achievementCatalogueEntry).max(200),
  awards: z.array(achievementAward).max(200),
});

export const achievementCollection = z.object({
  profileId: z.string().uuid().nullable(),
  account: achievementSubject,
  profile: achievementSubject,
});

export const achievementHolderStats = z.array(z.object({
  slug: z.string().min(2).max(64),
  holder_count: z.number().int().nonnegative().safe(),
  eligible_accounts: z.number().int().nonnegative().safe(),
  holder_percentage: z.number().min(0).max(100),
})).max(200);

export type PublicAchievement = z.infer<typeof publicAchievement>;
export type AchievementCatalogueEntry = z.infer<typeof achievementCatalogueEntry>;
export type AchievementCollection = z.infer<typeof achievementCollection>;
export type AchievementHolderStat = z.infer<typeof achievementHolderStats>[number];
