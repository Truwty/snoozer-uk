import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENT_ICON_KEYS } from "../src/components/achievement-badges";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("public replacement achievements", () => {
  it("provides original SVG artwork for every seeded catalogue icon key", async () => {
    const migration = await read("supabase/migrations/20261201091329_achievement_engine_and_catalogue.sql");
    const seeded = [...migration.matchAll(/\('([^']+)','[^']+','[^']+','([a-z][a-z0-9-]+)','(identity|contribution|community|reach|activity|growth|seasonal|collectible)'/g)]
      .map((match) => match[2]);
    expect([...new Set(seeded)].sort()).toEqual([...ACHIEVEMENT_ICON_KEYS].sort());
  });

  it("validates the public RPC contract without modifying the published profile document schema", async () => {
    const schema = await read("src/lib/achievement-badges.ts");
    const server = await read("src/lib/profiles-server.ts");
    const migration = await read("supabase/migrations/20261201091329_achievement_engine_and_catalogue.sql");
    expect(schema).toContain('name: z.string().min(1).max(64)');
    expect(schema).toContain('iconKey: z.string().regex');
    expect(schema).toContain('const achievementRarity = z.enum(["common", "uncommon", "rare", "epic", "legendary", "mythic"])');
    expect(schema).toContain("rarity: achievementRarity");
    expect(server).toContain('rpc("get_public_profile_achievements"');
    expect(server).toContain("publicAchievements.safeParse(data)");
    expect(server).toContain("return [];");
    expect(migration).toContain("public.get_public_profile_achievements(p_username text)");
    expect(migration).toContain("'iconKey',c.icon_key");
    expect(migration).toContain("a.is_public and a.revoked_at is null");
  });

  it("loads earned public achievements with the profile and renders them beneath the identity", async () => {
    const [route, renderer, component] = await Promise.all([
      read("src/app/[username]/page.tsx"),
      read("src/components/profile-card.tsx"),
      read("src/components/achievement-badges.tsx"),
    ]);
    expect(route).toContain("readPublicAchievements(profile.username)");
    expect(route).toContain("achievements={achievements}");
    expect(renderer).toContain("AchievementBadgeList");
    expect(renderer).toContain("achievements?: PublicAchievement[]");
    expect(renderer).toContain("!preview && achievements.length > 0");
    expect(component).toContain('role={label ? "img" : undefined} aria-label={label}');
    expect(component).toContain('<span className="profile-achievement-icon" title={label} tabIndex={0} aria-label={label}>');
    expect(component).toContain("ACHIEVEMENT_ICON_KEYS");
    expect(renderer).not.toContain("ProfileBadgeList");
    expect(renderer).not.toContain("profile-owner-badge");
  });

  it("keeps the badge strip compact and responsive on the dark profile surface", async () => {
    const css = await read("src/app/public-profile-refresh.css");
    for (const selector of [
      ".profile-achievement-strip",
      ".profile-achievement-list",
      ".profile-achievement-icon",
      '.profile-achievement-item[data-category="identity"]',
      '.profile-achievement-item[data-category="collectible"]',
    ]) expect(css).toContain(selector);
    expect(css).toContain("width:34px");
    expect(css).toContain("flex-wrap:wrap");
    expect(css).toContain("profile-achievement-overflow");
  });

  it("opens extra achievements in a bounded overlay without expanding the profile", async () => {
    const css = await read("src/app/public-profile-refresh.css");
    expect(css).not.toContain(".profile-achievement-overflow[open] { display:contents; }");
    expect(css).toContain(".profile-achievement-overflow[open] {\n  display:block;");
    expect(css).toContain("position:absolute;");
    expect(css).toContain("max-height:min(320px,50svh);");
    expect(css).toContain("overflow-y:auto;");
    expect(css).toContain("grid-template-columns:repeat(4,32px);");
  });
});
