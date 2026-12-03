import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Seasonal giveaway entry and draw controls", () => {
  it("keeps giveaway tables private and denies direct table access", async () => {
    const migration = await read("supabase/migrations/20261203203635_seasonal_control_plane.sql");
    expect(migration).toContain("create table if not exists snoozer.seasonal_giveaways");
    expect(migration).toContain("create table if not exists snoozer.seasonal_giveaway_entries");
    expect(migration).toContain("purchase_required boolean not null default false check (purchase_required=false)");
    expect(migration).toContain("'seasonal_giveaways','seasonal_giveaway_entries'");
    expect(migration).toContain("enable row level security");
    expect(migration).toContain("revoke all on snoozer.%I from public,anon,authenticated,service_role");
  });

  it("requires an email-verified account, explicit 18+ confirmation and the current accepted rules version", async () => {
    const migration = await read("supabase/migrations/20261203203647_seasonal_giveaways.sql");
    expect(migration).toContain("actor uuid := snoozer.verified_user()");
    expect(migration).toContain("p_age_confirmed is distinct from true");
    expect(migration).toContain("giveaway.rules_version<>p_rules_version");
    expect(migration).toContain("giveaway.purchase_required is distinct from false");
    expect(migration).toContain("age_confirmed_at");
    expect(migration).toContain("on conflict(giveaway_id,owner_id) do nothing");
    expect(migration).toContain("grant execute on function public.enter_seasonal_giveaway(uuid,text,boolean)");
    expect(migration).not.toMatch(/stripe\.(checkout|prices|products|subscriptions)/i);
  });

  it("auto-opens scheduled entries only inside the London event window and closes on expiry", async () => {
    const migration = await read("supabase/migrations/20261203203649_seasonal_giveaway_scheduling.sql");
    expect(migration).toContain("time zone 'Europe/London'");
    expect(migration).toContain("g.starts_at<=now() and g.ends_at>now()");
    expect(migration).toContain("then 'open'");
    expect(migration).toContain("then 'closed'");
    expect(migration).toContain("giveaway.status not in ('scheduled','open')");
  });

  it("keeps entrant identities private and only returns them in the Owner AAL2 view", async () => {
    const [migration, publicPage, ownerPage] = await Promise.all([
      read("supabase/migrations/20261203203647_seasonal_giveaways.sql"),
      read("src/app/events/page.tsx"),
      read("src/app/owner/seasonal-worlds/page.tsx"),
    ]);
    const publicFunction = migration.slice(
      migration.indexOf("create or replace function public.get_seasonal_giveaways"),
      migration.indexOf("create or replace function public.enter_seasonal_giveaway"),
    );
    expect(publicFunction).not.toContain("winnerOwnerId");
    expect(publicFunction).not.toContain("'owner_id',");
    expect(publicFunction).toContain("'entered'");
    expect(migration).toContain("actor uuid := snoozer.admin_actor(true)");
    expect(migration).toContain("'winnerOwnerId',g.winner_owner_id");
    expect(ownerPage).toContain("owner_get_seasonal_giveaways");
    expect(ownerPage).toContain("Winner account ID");
    expect(publicPage).toContain("seasonal-giveaway-entry-form");
    expect(publicPage).toContain("Enter for free");
  });

  it("uses a random, idempotent Owner-only draw and writes the winner to the audit log", async () => {
    const [migration, scheduling] = await Promise.all([
      read("supabase/migrations/20261203203647_seasonal_giveaways.sql"),
      read("supabase/migrations/20261203203649_seasonal_giveaway_scheduling.sql"),
    ]);
    expect(migration).toContain("snoozer.admin_actor(true)");
    expect(migration).toContain("order by gen_random_uuid()");
    expect(migration).toContain("if giveaway.status='drawn' then");
    expect(migration).toContain("'seasonal.giveaway_drawn'");
    expect(migration).toContain("'winner_owner_id',winner");
    expect(scheduling).toContain("age_confirmed_at is not null");
  });

  it("adds AAL2 protected Owner controls and the free-entry account action", async () => {
    const [ownerActions, ownerPage, publicActions, terms, privacy] = await Promise.all([
      read("src/app/owner/seasonal-worlds/actions.ts"),
      read("src/app/owner/seasonal-worlds/page.tsx"),
      read("src/app/events/actions.ts"),
      read("src/app/terms/page.tsx"),
      read("src/app/privacy/page.tsx"),
    ]);
    expect(ownerActions).toContain("owner_set_seasonal_giveaway");
    expect(ownerActions).toContain("owner_draw_seasonal_giveaway");
    expect(ownerActions).toContain("ownerAal2Client()");
    expect(ownerPage).toContain("Create a free giveaway");
    expect(ownerPage).toContain("Run random draw");
    expect(publicActions).toContain('client.rpc("enter_seasonal_giveaway"');
    expect(terms).toContain("Entry is free: no purchase, subscription, donation, paid membership or payment is required");
    expect(privacy).toContain("giveaway rules version you accepted");
  });
});
