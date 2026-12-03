import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Seasonal reward engine", () => {
  it("stores unique Europe/London activity days and idempotent claims", async () => {
    const migration = await read("supabase/migrations/20261203185500_seasonal_reward_engine.sql");
    expect(migration).toContain("primary key(owner_id,campaign_id,activity_date)");
    expect(migration).toContain("unique(owner_id,challenge_id)");
    expect(migration).toContain("unique(owner_id,daily_reward_id)");
    expect(migration).toContain("on conflict(owner_id,campaign_id,activity_date) do nothing");
    expect(migration).toContain("on conflict(owner_id,challenge_id) do nothing");
    expect(migration).toContain("on conflict(owner_id,daily_reward_id) do nothing");
    expect(migration).toContain("Europe/London");
    const dailySeedStart = migration.indexOf("insert into snoozer.seasonal_daily_rewards(");
    const dailySeedEnd = migration.indexOf("on conflict(campaign_id,day_index) do nothing;",dailySeedStart);
    const dailySeed = migration.slice(dailySeedStart,dailySeedEnd);
    expect(dailySeed).toContain("day_value.claim_date");
    expect(dailySeed).not.toContain("d.claim_date");
  });

  it("records daily activity only after an explicit account-holder check-in", async () => {
    const [page,actions] = await Promise.all([
      read("src/app/events/page.tsx"),
      read("src/app/events/actions.ts"),
    ]);
    expect(page).toContain("recordSeasonalDailyVisit");
    expect(page).toContain("Check in today");
    expect(page).not.toContain('await client.rpc("record_seasonal_daily_visit")');
    expect(actions).toContain('client.rpc("record_seasonal_daily_visit")');
  });

  it("uses Snoozer's verified account and existing achievement ownership ledger", async () => {
    const migration = await read("supabase/migrations/20261203185500_seasonal_reward_engine.sql");
    expect(migration).toContain("snoozer.verified_user()");
    expect(migration).toContain("insert into snoozer.achievement_awards");
    expect(migration).toContain("'event'");
    expect(migration).not.toContain("insert into snoozer.entitlement_grants");
  });

  it("persists incomplete progress without awarding any points or cosmetics", async () => {
    const migration = await read("supabase/migrations/20261203185500_seasonal_reward_engine.sql");
    const claim = migration.slice(migration.indexOf("create or replace function public.claim_seasonal_challenge"), migration.indexOf("create or replace function public.claim_seasonal_daily_reward"));
    expect(claim).toContain("'requirements_not_met'");
    expect(claim).toContain("return jsonb_build_object");
    expect(claim).not.toContain("raise exception 'Challenge requirements have not been met'");
    expect(claim.indexOf("'requirements_not_met'")).toBeLessThan(claim.indexOf("insert into snoozer.seasonal_reward_claims"));
  });

  it("keeps points append-only and rejects duplicate reward grants", async () => {
    const campaignMigration = await read("supabase/migrations/20261203184500_seasonal_control_plane.sql");
    const migration = await read("supabase/migrations/20261203185500_seasonal_reward_engine.sql");
    expect(campaignMigration).toContain("unique(owner_id,campaign_id,idempotency_key)");
    expect(migration).toContain("on conflict(owner_id,campaign_id,idempotency_key) do nothing");
    expect(campaignMigration).toContain("source text not null");
    expect(migration).toContain("source in ('challenge','daily_reward','owner_adjustment','reversal')");
  });

  it("enables RLS, revokes direct table access and exposes only the verified RPCs", async () => {
    const migration = await read("supabase/migrations/20261203185500_seasonal_reward_engine.sql");
    expect(migration).toContain("alter table snoozer.%I enable row level security");
    expect(migration).toContain("revoke all on snoozer.%I from public,anon,authenticated,service_role");
    expect(migration).toMatch(/grant execute on function public\.record_seasonal_daily_visit\(\)/);
    expect(migration).toMatch(/public\.claim_seasonal_challenge\(uuid\)/);
    expect(migration).toMatch(/public\.claim_seasonal_daily_reward\(uuid\)/);
    expect(migration).toContain("to authenticated");
  });

  it("does not create a separate user inventory or subscription entitlement path", async () => {
    const migration = await read("supabase/migrations/20261203185500_seasonal_reward_engine.sql");
    expect(migration).not.toContain("create table if not exists snoozer.user_cosmetics");
    expect(migration).not.toContain("insert into snoozer.entitlement_grants");
    expect(migration).not.toContain("premium_live_subscriptions");
  });
});
