import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Owner achievement administration", () => {
  it("adds the management page to the privileged Owner navigation", async () => {
    const [navigation, page, retiredRoute] = await Promise.all([
      read("src/components/owner-navigation.tsx"),
      read("src/app/owner/achievements/page.tsx"),
      read("src/app/owner/badges/page.tsx"),
    ]);
    expect(navigation).toContain('href: "/owner/achievements"');
    expect(page).toContain("await requireOwner()");
    expect(page).toContain('robots: { index: false, follow: false }');
    expect(retiredRoute).toContain('redirect("/owner/achievements")');
  });

  it("uses the existing paginated Owner account search and detail RPCs", async () => {
    const page = await read("src/app/owner/achievements/page.tsx");
    expect(page).toContain('client.rpc("owner_user_search_page"');
    expect(page).toContain('client.rpc("owner_user_detail"');
    expect(page).toContain("Email, username or account UID");
    expect(page).toContain("account.verified");
    expect(page).toContain("account.profiles");
  });

  it("loads only the manual/event catalogue and the selected account's award ledger", async () => {
    const [page, migration] = await Promise.all([
      read("src/app/owner/achievements/page.tsx"),
      read("supabase/migrations/20261201091351_owner_achievement_admin.sql"),
    ]);
    expect(page).toContain('"owner_get_achievement_admin_data"');
    expect(migration).toContain("snoozer.achievement_catalog");
    expect(migration).toContain("snoozer.achievement_awards");
    expect(migration).toContain("c.award_mode in ('manual', 'event')");
    expect(migration).toContain("limit 500");
    expect(migration).toContain("auth.users u");
    expect(migration).toContain("u.email_confirmed_at is not null");
  });

  it("gates the projection and mutations on Owner AAL2", async () => {
    const [migration, actions] = await Promise.all([
      read("supabase/migrations/20261201091351_owner_achievement_admin.sql"),
      read("src/app/owner/achievements/actions.ts"),
    ]);
    expect(migration).toContain("snoozer.admin_actor(true)");
    expect(migration).toContain("revoke all on function public.owner_get_achievement_admin_data(uuid)");
    expect(migration).toContain("to authenticated");
    expect(migration).not.toContain("to anon");
    expect(actions).toContain("client.auth.mfa.getAuthenticatorAssuranceLevel()");
    expect(actions).toContain('currentLevel === "aal2"');
    expect(actions).toContain('client.rpc("owner_award_achievement"');
    expect(actions).toContain('client.rpc("owner_revoke_achievement"');
  });

  it("validates award reasons and delegates writes to the audited database RPCs", async () => {
    const [actions, phaseTwo] = await Promise.all([
      read("src/app/owner/achievements/actions.ts"),
      read("supabase/migrations/20261201091329_achievement_engine_and_catalogue.sql"),
    ]);
    expect(actions).toContain("z.string().trim().min(8).max(500)");
    expect(actions).toContain("p_owner: owner.data");
    expect(actions).toContain("p_profile:");
    expect(actions).toContain("p_slug: slug.data");
    expect(actions).toContain("p_award: award.data");
    expect(phaseTwo).toContain("insert into snoozer.admin_audit_events");
    expect(phaseTwo).toContain("'achievement.award'");
    expect(phaseTwo).toContain("'achievement.revoke'");
    expect(actions).not.toContain("insert into snoozer.achievement_awards");
    expect(actions).not.toContain("update snoozer.achievement_awards");
  });

  it("keeps automatic milestones and cosmetics outside the manual Owner award catalogue", async () => {
    const [page, migration] = await Promise.all([
      read("src/app/owner/achievements/page.tsx"),
      read("supabase/migrations/20261201091351_owner_achievement_admin.sql"),
    ]);
    expect(page).toContain("Automatic milestones and future cosmetics are not manually claimable.");
    expect(migration).toContain("and not c.is_shop_item");
    expect(migration).not.toContain("insert into snoozer.achievement_awards");
    expect(page).toContain("AchievementBadgeGlyph");
  });

  it("keeps the Studio page free of Owner award and revocation actions", async () => {
    const studio = await read("src/app/studio/badges/page.tsx");
    expect(studio).not.toContain("owner_award_achievement");
    expect(studio).not.toContain("owner_revoke_achievement");
  });
});
