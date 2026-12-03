import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { getSeasonalEventsForYear } from "../src/lib/seasonal/calendar";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");
const seasonalSlugs = ["new-year-frame","new-year-avatar","new-year-name","new-year-background","new-year-links","new-year-glow","valentines-frame","valentines-avatar","valentines-name","valentines-background","valentines-links","valentines-glow","halloween-frame","halloween-avatar","halloween-name","halloween-background","halloween-links","halloween-glow","thanksgiving-frame","thanksgiving-avatar","thanksgiving-name","thanksgiving-background","thanksgiving-links","thanksgiving-glow","anniversary-frame","anniversary-avatar","anniversary-name","anniversary-background","anniversary-links","anniversary-glow","christmas-frame","christmas-avatar","christmas-name","christmas-background","christmas-links","christmas-glow"] as const;

describe("Seasonal collectible catalogue", () => {
  it("seeds 36 first-release visuals across all six seasonal worlds", async () => {
    const migration = await read("supabase/migrations/20261203191500_seasonal_cosmetic_catalogue.sql");
    expect(seasonalSlugs).toHaveLength(36);
    expect(new Set(seasonalSlugs).size).toBe(36);
    for (const slug of seasonalSlugs) expect(migration).toContain("'" + slug + "'");
    for (const [id] of [["new-year","New Year's"],["valentines","Valentine's"],["halloween","Halloween"],["thanksgiving","Thanksgiving"],["anniversary","Snoozer Anniversary"],["christmas","Christmas"]]) {
      expect(seasonalSlugs.filter((slug) => slug.startsWith(id + "-"))).toHaveLength(6);
    }
    expect(migration).toContain('"family":"seasonal"');
  });

  it("keeps new items unpriced and off-sale until the existing release gates are satisfied", async () => {
    const migration = await read("supabase/migrations/20261203191500_seasonal_cosmetic_catalogue.sql");
    expect(migration).toContain("true,false,true");
    expect(migration).not.toContain("insert into snoozer.achievement_shop_prices");
    expect(migration).not.toContain("insert into snoozer.achievement_awards");
    expect(migration).not.toMatch(/stripe\.(prices|products)\.(create|update)/i);
    const shop = await read("supabase/migrations/20261203192000_seasonal_shop_archive.sql");
    expect(shop).toContain("'seasonal'");
    expect(shop).toContain("coalesce(policy_ready,false) and c.shop_enabled and sp.price_id is not null");
  });

  it("reuses the existing six-slot profile equipment catalogue and ownership ledger", async () => {
    const [migration, reader, page, actions, styles] = await Promise.all([
      read("supabase/migrations/20261203191500_seasonal_cosmetic_catalogue.sql"),
      read("src/lib/profile-cosmetics.ts"),
      read("src/app/studio/cosmetics/page.tsx"),
      read("src/app/studio/cosmetics/actions.ts"),
      read("src/app/styles.css"),
    ]);
    expect(migration).toContain("insert into snoozer.profile_cosmetic_catalog(slug,slot,variant)");
    expect(migration).toContain("profile_cosmetic_catalog_variant_check");
    expect(reader).toContain("new-year-frame");
    expect(reader).toContain("christmas-glow");
    expect(reader).toContain(".max(59)");
    expect(page).toContain(".max(59)");
    expect(actions).toContain("set_profile_cosmetic_equipped");
    expect(styles).toContain('.profile-card[data-profile-cosmetics~="new-year-frame"]');
    expect(styles).toContain('.profile-card[data-profile-cosmetics~="christmas-glow"]');
  });

  it("adds a seasonal shop filter without changing checkout eligibility", async () => {
    const [migration, page, browser] = await Promise.all([
      read("supabase/migrations/20261203192000_seasonal_shop_archive.sql"),
      read("src/app/studio/shop/page.tsx"),
      read("src/components/cosmetic-shop-browser.tsx"),
    ]);
    expect(migration).toContain("public.get_my_achievement_shop_catalogue");
    expect(migration).toContain("coalesce(policy_ready,false) and c.shop_enabled and sp.price_id is not null");
    expect(page).toContain('"seasonal"');
    expect(browser).toContain('family: "seasonal"');
    expect(browser).toContain('filter === "seasonal"');
    expect(browser).toContain("Seasonal <span>{counts.seasonal}</span>");
  });

  it("exposes a safe read-only archive without exposing customer ownership", async () => {
    const [migration, reader, page] = await Promise.all([
      read("supabase/migrations/20261203192000_seasonal_shop_archive.sql"),
      read("src/lib/seasonal/collectibles.ts"),
      read("src/app/collections/page.tsx"),
    ]);
    expect(migration).toContain("public.get_seasonal_cosmetic_archive");
    expect(migration).toContain("from snoozer.achievement_catalog");
    expect(migration).toContain("grant execute on function public.get_seasonal_cosmetic_archive(integer,integer)");
    expect(migration).not.toContain("'owned'");
    expect(reader).toContain('rpc("get_seasonal_cosmetic_archive"');
    expect(page).toContain("Seasonal collections");
    expect(page).toContain("Ownership and availability are separate from the archive");
  });

  it("keeps the 2026 seasonal calendar stable while the collectible archive grows", () => {
    const items = getSeasonalEventsForYear(2026);
    expect(items.filter((item) => item.id === "new-year")[0]).toMatchObject({
      startDate:"2026-12-28", endDate:"2027-01-05",
    });
    expect(items.filter((item) => item.id === "thanksgiving")[0]).toMatchObject({
      startDate:"2026-11-23", endDate:"2026-11-29",
    });
  });
});
