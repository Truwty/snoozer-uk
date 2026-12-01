import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const migration = read("supabase/migrations/20261201110000_achievement_engine_and_catalogue.sql");

describe("replacement achievement engine", () => {
  it("keeps the catalogue, event journal, progress and award ledger private", () => {
    for (const table of [
      "achievement_catalog",
      "achievement_events",
      "achievement_progress",
      "achievement_awards",
      "achievement_activity_days",
      "achievement_profile_stats",
      "achievement_profile_days",
      "achievement_legacy_awards",
      "achievement_legacy_mappings",
    ]) {
      expect(migration).toContain("alter table snoozer." + table + " enable row level security");
      expect(migration).toContain("snoozer." + table);
    }
    expect(migration).toContain("from public,anon,authenticated,service_role");
  });

  it("archives legacy awards without automatically converting them", () => {
    expect(migration).toContain("insert into snoozer.achievement_legacy_awards");
    expect(migration).toContain("insert into snoozer.achievement_legacy_mappings(legacy_slug)");
    expect(migration).toContain("'pending'");
    expect(migration).not.toContain("insert into snoozer.achievement_awards select");
    expect(migration).not.toContain("drop table if exists snoozer.profile_badges");
  });

  it("keeps cosmetic catalogue entries unavailable until the shop phase", () => {
    expect(migration).toContain("'cosmetic',null,null,0,true,false,true");
    expect(migration).toContain("shop_enabled boolean not null default false");
    expect(migration).toContain("check (not shop_enabled or is_shop_item)");
    expect(migration).not.toContain("create function public.prepare_achievement_checkout");
  });

  it("uses verified analytics aggregates and threshold-crossing refreshes", () => {
    expect(migration).toContain("create trigger achievement_profile_analytics_capture");
    expect(migration).toContain("create trigger achievement_stats_threshold_refresh");
    expect(migration).toContain("create trigger achievement_profile_publish_refresh");
    expect(migration).toContain("profile_view_days");
    expect(migration).toContain("achievement_profile_days");
    expect(migration).not.toContain("browser_key");
  });

  it("restricts manual awards to MFA-gated Owners and records administrative evidence", () => {
    expect(migration).toContain("snoozer.admin_actor(true)");
    expect(migration).toContain("insert into snoozer.admin_audit_events");
    expect(migration).toContain("public.owner_award_achievement");
    expect(migration).toContain("public.owner_revoke_achievement");
  });

  it("limits trusted service events to an explicit allow-list and idempotency key", () => {
    expect(migration).toContain("public.record_achievement_event");
    expect(migration).toContain("auth.jwt()->>'role'");
    expect(migration).toContain("on conflict(event_key) do nothing");
    expect(migration).toContain("to service_role");
  });

  it("records activity after successful authentication without making telemetry sign-in-critical", () => {
    for (const path of [
      "src/app/auth/actions.ts",
      "src/app/auth/callback/route.ts",
      "src/app/auth/yapper/callback/route.ts",
      "src/app/studio/account/actions.ts",
    ]) {
      const source = read(path);
      expect(source).toContain('rpc("record_my_achievement_activity")');
      expect(source).toContain("Achievement telemetry must never block");
    }
  });
});
