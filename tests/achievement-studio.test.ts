import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENT_ICON_KEYS } from "../src/components/achievement-badges";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Studio achievement collection", () => {
  it("loads account and selected-profile catalogues through the verified user's RPC", async () => {
    const [page, schema, layout] = await Promise.all([
      read("src/app/studio/badges/page.tsx"),
      read("src/lib/achievement-badges.ts"),
      read("src/app/studio/layout.tsx"),
    ]);
    expect(page).toContain('client.rpc("get_my_achievements", { p_profile: draft.profile_id })');
    expect(page).toContain("achievementCollection.safeParse(collectionResponse.data)");
    expect(schema).toContain('state: z.enum(["locked", "in_progress", "earned", "revoked"])');
    expect(schema).toContain("account: achievementSubject");
    expect(schema).toContain("profile: achievementSubject");
    expect(layout).toContain('import "./studio-achievements.css";');
  });


  it("distinguishes complete platform-owner collection grants from verified milestone progress", async () => {
    const [page, schema, migration] = await Promise.all([
      read("src/app/studio/badges/page.tsx"),
      read("src/lib/achievement-badges.ts"),
      read("supabase/migrations/20261201120110_owner_full_achievement_collection.sql"),
    ]);
    expect(schema).toContain('awardSource: z.enum(["automatic", "owner", "event", "shop", "legacy"]).nullable().optional()');
    expect(page).toContain('entry.awardSource === "owner"');
    expect(page).toContain("complete collection access");
    expect(migration).toContain("cross join snoozer.achievement_catalog c");
    expect(migration).toContain("'owner'");
    expect(migration).toContain("'awardSource'");
    expect(migration).toContain("get_my_achievements");
    expect(migration).not.toContain("insert into snoozer.achievement_shop_purchases");
  });

  it("uses the same catalogue SVG glyph registry as public profiles", async () => {
    const [page, renderer] = await Promise.all([
      read("src/app/studio/badges/page.tsx"),
      read("src/components/achievement-badges.tsx"),
    ]);
    expect(page).toContain("AchievementBadgeGlyph");
    expect(renderer).toContain("export function AchievementBadgeGlyph");
    expect(ACHIEVEMENT_ICON_KEYS.length).toBe(60);
  });

  it("gives achievement glyphs a descriptive accessible name wherever they are displayed", async () => {
    const [renderer, publicPage, ownerPage, shopBrowser] = await Promise.all([
      read("src/components/achievement-badges.tsx"),
      read("src/app/studio/badges/page.tsx"),
      read("src/app/owner/achievements/page.tsx"),
      read("src/components/cosmetic-shop-browser.tsx"),
    ]);
    expect(renderer).toContain('role={label ? "img" : undefined}');
    expect(renderer).toContain('aria-label={label}');
    expect(publicPage).toContain('label={entry.name + ". " + entry.description}');
    expect(ownerPage).toContain('label={entry.name + ". " + entry.description}');
    expect(ownerPage).toContain('label={award.name + ". " + award.description}');
    expect(shopBrowser).toContain('label={item.name + ". " + item.description}');
  });

  it("calculates holder percentages from aggregate verified-account counts only", async () => {
    const [migration, page, schema] = await Promise.all([
      read("supabase/migrations/20261201091342_achievement_holder_stats.sql"),
      read("src/app/studio/badges/page.tsx"),
      read("src/lib/achievement-badges.ts"),
    ]);
    expect(migration).toContain("count(distinct a.owner_id)");
    expect(migration).toContain("u.email_confirmed_at is not null");
    expect(migration).toContain("round(coalesce(h.holder_count,0)::numeric * 100 / p.eligible_accounts,1)");
    expect(migration).toContain("grant execute on function public.get_public_achievement_holder_stats()");
    expect(migration).toContain("to anon,authenticated");
    expect(schema).toContain("holder_percentage: z.number().min(0).max(100)");
    expect(page).toContain('client.rpc("get_public_achievement_holder_stats")');
    expect(page).toContain("holderStatsAvailable");
    expect(migration).not.toContain("email text");
    expect(migration).not.toContain("identity_data");
    expect(migration).not.toContain("award_reason");
  });

  it("does not introduce a client claim or cosmetics purchase path", async () => {
    const [page, migration] = await Promise.all([
      read("src/app/studio/badges/page.tsx"),
      read("supabase/migrations/20261201091342_achievement_holder_stats.sql"),
    ]);
    expect(page).not.toContain("owner_award_achievement");
    expect(page).not.toContain("checkout");
    expect(migration).not.toContain("insert into snoozer.achievement_awards");
  });

  it("keeps the catalogue responsive and exposes accessible progress semantics", async () => {
    const [css, page] = await Promise.all([
      read("src/app/studio/studio-achievements.css"),
      read("src/app/studio/badges/page.tsx"),
    ]);
    expect(css).toContain(".studio-achievement-grid");
    expect(css).toContain("grid-template-columns:repeat(2,minmax(0,1fr))");
    expect(css).toContain("@media (max-width:64rem)");
    expect(page).toContain('role="progressbar"');
    expect(page).toContain('aria-valuenow={Math.min(entry.progress, entry.target)}');
  });
});
