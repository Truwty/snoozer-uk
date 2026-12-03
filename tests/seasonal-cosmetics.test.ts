import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");
const expectedSeasons = ["new-year","valentines","halloween","thanksgiving","anniversary","christmas"] as const;
const expectedSlots = ["border","avatar","background","name","links","glow"] as const;

describe("Seasonal cosmetic foundations", () => {
  it("seeds six unlisted, unpriced cosmetics per seasonal world", async () => {
    const migration = await read("supabase/migrations/20261203203621_seasonal_cosmetic_foundations.sql");
    const catalogueStart = migration.indexOf("insert into snoozer.achievement_catalog(");
    const catalogueEnd = migration.indexOf("on conflict (slug) do nothing;", catalogueStart);
    const catalogueRows = migration.slice(catalogueStart, catalogueEnd);
    for (const season of expectedSeasons) {
      const entries = catalogueRows.match(new RegExp("\\('" + season + "-[^']+','", "g")) ?? [];
      expect(entries).toHaveLength(6);
    }
    expect(catalogueRows.match(/'seasonal','/g)).toHaveLength(36);
    expect(catalogueRows).toContain("'cosmetic'");
    expect(catalogueRows).toContain("true,false,true");
    expect(migration).toContain("'shopEnabled'");
    expect(migration).toContain("grant execute on function public.get_my_achievement_shop_catalogue() to authenticated");
    expect(migration).not.toContain("stripe.prices.create");
    expect(migration.toLowerCase()).not.toContain("insert into snoozer.achievement_shop_prices");
  });

  it("includes one seasonal cosmetic in each existing profile equipment slot per event", async () => {
    const migration = await read("supabase/migrations/20261203203621_seasonal_cosmetic_foundations.sql");
    const equipmentStart = migration.indexOf("insert into snoozer.profile_cosmetic_catalog");
    const equipmentEnd = migration.indexOf("on conflict (slug) do nothing;", equipmentStart);
    const equipmentRows = migration.slice(equipmentStart, equipmentEnd);
    for (const season of expectedSeasons) {
      const slugs = new Set(equipmentRows.match(new RegExp("'" + season + "-[^']+'", "g")) ?? []);
      expect(slugs.size).toBe(6);
      for (const slot of expectedSlots) expect(equipmentRows).toContain("'" + slot + "'");
    }
  });

  it("keeps every seasonal item unavailable until a separate Owner-approved Price and listing exist", async () => {
    const migration = await read("supabase/migrations/20261203203621_seasonal_cosmetic_foundations.sql");
    expect(migration).toContain("shop_enabled,enabled");
    expect(migration).toContain("true,false,true");
    expect(migration).toContain("sp.price_id is not null");
    expect(migration).toContain("c.shop_enabled");
  });

  it("does not touch recurring subscription products or entitlements", async () => {
    const migration = await read("supabase/migrations/20261203203621_seasonal_cosmetic_foundations.sql");
    expect(migration).not.toContain("premium_live_prices");
    expect(migration).not.toContain("premium_live_subscriptions");
    expect(migration).not.toContain("entitlement_grants");
  });

  it("extends both public profile and Studio inventory validation to exactly 59 catalogue entries", async () => {
    const [cosmetics, studio] = await Promise.all([
      read("src/lib/profile-cosmetics.ts"),
      read("src/app/studio/cosmetics/page.tsx"),
    ]);
    expect(cosmetics).toContain(".max(59)");
    expect(studio).toContain(".max(59)");
    for (const season of expectedSeasons) {
      expect(cosmetics).toContain(season + "-");
    }
  });
});
