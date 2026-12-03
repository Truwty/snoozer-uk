import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");
const expectedSeasons = ["new-year","valentines","halloween","thanksgiving","anniversary","christmas"] as const;
const expectedSlots = ["border","avatar","background","name","links","glow"] as const;

describe("Seasonal cosmetic foundations", () => {
  it("seeds six unlisted, unpriced cosmetics per seasonal world", async () => {
    const migration = await read("supabase/migrations/20261203183500_seasonal_cosmetic_foundations.sql");
    for (const season of expectedSeasons) {
      const entries = migration.match(new RegExp("\\('" + season + "-[^']+','", "g")) ?? [];
      expect(entries).toHaveLength(6);
    }
    expect(migration).toContain("'seasonal','");
    expect(migration).toContain("'cosmetic'");
    expect(migration).toContain("true,false,true");
    expect(migration).toContain("'shopEnabled'");
    expect(migration).toContain("grant execute on function public.get_my_achievement_shop_catalogue() to authenticated");
    expect(migration).not.toContain("stripe.prices.create");
    expect(migration.toLowerCase()).not.toContain("insert into snoozer.achievement_shop_prices");
  });

  it("includes one seasonal cosmetic in each existing profile equipment slot per event", async () => {
    const migration = await read("supabase/migrations/20261203183500_seasonal_cosmetic_foundations.sql");
    for (const season of expectedSeasons) {
      const values = migration.slice(migration.indexOf("insert into snoozer.profile_cosmetic_catalog"), migration.indexOf("on conflict (slug) do nothing;", migration.indexOf("insert into snoozer.profile_cosmetic_catalog")));
      for (const slot of expectedSlots) expect(values).toContain("'" + slot + "'");
      expect(values.match(new RegExp("'" + season + "-[^']+'", "g"))?.length).toBeGreaterThanOrEqual(6);
    }
  });

  it("keeps all seasonal items out of sale until a separate Owner-approved Price and listing exist", async () => {
    const migration = await read("supabase/migrations/20261203183500_seasonal_cosmetic_foundations.sql");
    expect(migration).toContain("shop_enabled,enabled");
    expect(migration).toContain("true,false,true");
    expect(migration).toContain("sp.price_id is not null");
    expect(migration).toContain("c.shop_enabled");
  });

  it("does not touch recurring subscription products or entitlements", async () => {
    const migration = await read("supabase/migrations/20261203183500_seasonal_cosmetic_foundations.sql");
    expect(migration).not.toContain("premium_live_prices");
    expect(migration).not.toContain("premium_live_subscriptions");
    expect(migration).not.toContain("entitlement_grants");
  });
});
