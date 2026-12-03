import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { getSeasonalEventsForRange, resolveActiveSeason } from "../src/lib/seasonal/calendar";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Seasonal Worlds 3.0 security and calendar contracts", () => {
  it("keeps event date configuration private with a narrow public read model", async () => {
    const sql = await read("supabase/migrations/20261203190500_seasonal_worlds_calendar_overrides.sql");
    expect(sql).toContain("create table snoozer.seasonal_event_overrides");
    expect(sql).toContain("alter table snoozer.seasonal_event_overrides enable row level security");
    expect(sql).toContain("revoke all on table snoozer.seasonal_event_overrides");
    expect(sql).toContain("public.get_seasonal_event_overrides");
    expect(sql).toContain("p_to_year - p_from_year > 4");
    expect(sql).toContain("'eventId',o.event_id");
    expect(sql).toContain("'startDate',o.start_date");
    expect(sql).toContain("grant execute on function public.get_seasonal_event_overrides(integer,integer)");
    expect(sql).not.toContain("grant select on table snoozer.seasonal_event_overrides");
  });

  it("requires the existing database-side Owner AAL2 checks and audits changes", async () => {
    const sql = await read("supabase/migrations/20261203190500_seasonal_worlds_calendar_overrides.sql");
    for (const name of ["owner_seasonal_overrides_snapshot","owner_set_seasonal_event_override","owner_clear_seasonal_event_override"]) {
      expect(sql).toContain("public." + name);
    }
    expect(sql).toContain("snoozer.admin_actor(false)");
    expect(sql).toContain("snoozer.admin_actor(true)");
    expect(sql).toContain("set search_path = ''");
    expect(sql).toContain("seasonal.event_override.set");
    expect(sql).toContain("seasonal.event_override.cleared");
    expect(sql).toContain("snoozer.admin_audit_events");
    expect(sql).toContain("revoke all on function public.owner_set_seasonal_event_override");
    expect(sql).toContain("grant execute on function public.owner_set_seasonal_event_override");
  });

  it("limits overrides to known annual events and bounded date windows", async () => {
    const sql = await read("supabase/migrations/20261203190500_seasonal_worlds_calendar_overrides.sql");
    expect(sql).toContain("'new-year','valentines','halloween','thanksgiving','anniversary','christmas'");
    expect(sql).toContain("end_date - start_date between 0 and 44");
    expect(sql).toContain("p_end_date - p_start_date not between 0 and 44");
    expect(sql).toContain("start_date >= make_date(season_year,1,1)");
    expect(sql).toContain("p_end_date > make_date(p_season_year + 1,1,31)");
  });

  it("applies date overrides and can pause an event without affecting other seasons", () => {
    const moved = [{ eventId: "christmas" as const, seasonYear: 2026, enabled: true, startDate: "2026-12-01", endDate: "2026-12-20" }];
    const paused = [{ ...moved[0], enabled: false }];
    expect(resolveActiveSeason(new Date("2026-12-10T12:00:00Z"), moved)?.startDate).toBe("2026-12-01");
    expect(resolveActiveSeason(new Date("2026-12-10T12:00:00Z"), paused)).toBeNull();
    expect(getSeasonalEventsForRange(2026, 2026, paused).find((item) => item.id === "christmas")?.enabled).toBe(false);
  });

  it("keeps Owner mutations behind the existing Owner shell and server-side AAL2 actions", async () => {
    const [layout, nav, page, actions] = await Promise.all([
      read("src/app/owner/layout.tsx"), read("src/components/owner-navigation.tsx"),
      read("src/app/owner/seasonal-worlds/page.tsx"), read("src/app/owner/seasonal-worlds/actions.ts"),
    ]);
    expect(layout).toContain("await requireOwner()");
    expect(nav).toContain("/owner/seasonal-worlds");
    expect(page).toContain('client.rpc("owner_seasonal_overrides_snapshot")');
    expect(actions).toContain("client.auth.mfa.getAuthenticatorAssuranceLevel()");
    expect(actions).toContain('client.rpc("owner_set_seasonal_event_override"');
    expect(actions).toContain('client.rpc("owner_clear_seasonal_event_override"');
    expect(actions).toContain('revalidatePath("/", "layout")');
    expect(actions).not.toMatch(/service_role|createClient\s*\(/);
  });

  it("keeps creator custom domains outside the site-wide seasonal theme", async () => {
    const [host, root, doc] = await Promise.all([
      read("src/lib/seasonal/host.ts"), read("src/app/layout.tsx"), read("docs/seasonal-worlds.md"),
    ]);
    expect(host).toContain("www.");
    expect(host).toContain("localhost");
    expect(host).not.toContain("snoozer-uk-staging.onrender.com");
    expect(root).toContain("isSeasonalSiteHost");
    expect(doc).toContain("creator-owned custom domains are excluded");
  });

  it("does not change Stripe products, live Prices, subscription tables or webhook handlers", async () => {
    const sql = await read("supabase/migrations/20261203190500_seasonal_worlds_calendar_overrides.sql");
    const doc = await read("docs/seasonal-worlds.md");
    expect(sql).not.toMatch(/stripe\.(prices|products|subscriptions)\.(create|update|del|cancel)/i);
    expect(sql).not.toContain("achievement_shop_prices");
    expect(sql).not.toContain("premium_live_prices");
    expect(doc).toContain("all current LIVE Stripe Prices");
  });
});
