import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { ACHIEVEMENT_ICON_KEYS } from "../src/components/achievement-badges";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Snoozer staff and plan profile recognition", () => {
  it("defines all ten configured Snoozer staff roles as non-purchasable identity markers", async () => {
    const migration = await read("supabase/migrations/20261204063403_community_staff_and_plan_profile_markers.sql");
    const roleKeys = [
      "admin", "senior_moderator", "moderator", "community_manager", "support_manager",
      "support_team", "ticket_support", "developer", "event_host", "community_helper",
    ];
    for (const key of roleKeys) {
      expect(migration).toContain('"community_role_key":"' + key + '"');
    }
    expect(migration).toContain("is_shop_item=false");
    expect(migration).toContain("award_mode");
  });

  it("uses icon glyphs that the final applied migration state supports", async () => {
    const migration = await read("supabase/migrations/20261204063403_community_staff_and_plan_profile_markers.sql");
    const iconFix = await read("supabase/migrations/20261204063531_fix_staff_ticket_support_icon.sql");
    const icons = [...migration.matchAll(/\\('staff-[^']+','[^']+','[^']+','([a-z][a-z0-9-]+)','identity'/g)]
      .map((match) => match[1]);
    expect(icons).toHaveLength(10);
    expect(iconFix).toContain("icon_key='list-checks'");
    const finalIcons = icons.map(icon => icon === "message-square" ? "list-checks" : icon);
    for (const icon of finalIcons) expect(ACHIEVEMENT_ICON_KEYS).toContain(icon);
  });

  it("sorts owner and staff markers before Plus, Pro, Studio and cosmetic achievements", async () => {
    const migration = await read("supabase/migrations/20261204063403_community_staff_and_plan_profile_markers.sql");
    expect(migration).toContain("sort_order=1");
    expect(migration).toContain("sort_order=2");
    expect(migration).toContain("'plan-plus'");
    expect(migration).toContain("'plan-pro'");
    expect(migration).toContain("'plan-studio'");
    expect(migration).toContain("order by c.sort_order,a.awarded_at,a.achievement_slug");
    expect(migration).toContain("e.expires_at>now()");
    expect(migration).toContain("not e.payment_held");
  });

  it("syncs only linked Discord and Yapper identities against provider role IDs", async () => {
    const [discordStore, discordWorker, yapperStore, yapperBot, yapperWorker] = await Promise.all([
      read("workers/discord-presence/discord-store.mjs"),
      read("workers/discord-presence/worker.mjs"),
      read("workers/yapper-bot/yapper-store.mjs"),
      read("workers/yapper-bot/community-bot.mjs"),
      read("workers/yapper-bot/worker.mjs"),
    ]);
    expect(discordStore).toContain('community_role_achievement_targets');
    expect(discordStore).toContain('community_role_achievement_sync');
    expect(discordWorker).toContain("GUILD_MEMBER_UPDATE");
    expect(discordWorker).toContain("syncCommunityRoleAchievements");
    expect(discordWorker).toContain("refreshCommunityRoleAchievements");
    expect(yapperStore).toContain('community_role_achievement_targets');
    expect(yapperStore).toContain('community_role_achievement_sync');
    expect(yapperBot).toContain("syncProfileRoleAchievements");
    expect(yapperWorker).toContain("lastRoleAchievementSyncAt");
  });

  it("explains each marker on hover and keeps a keyboard-accessible label", async () => {
    const component = await read("src/components/achievement-badges.tsx");
    const css = await read("src/app/public-profile-refresh.css");
    expect(component).toContain('className="profile-achievement-tooltip" role="tooltip"');
    expect(component).toContain("tabIndex={0} aria-label={label}");
    expect(component).toContain("achievements.slice(0, 12)");
    expect(component).toContain("achievements.slice(12)");
    expect(css).toContain(".profile-achievement-icon:hover > .profile-achievement-tooltip");
    expect(css).toContain(".profile-achievement-icon:focus-visible > .profile-achievement-tooltip");
  });
});
