import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Seasonal Owner controls", () => {
  it("protects the seasonal workspace with Owner and AAL2 checks", async () => {
    const [page,actions,layout] = await Promise.all([
      read("src/app/owner/seasonal-worlds/page.tsx"),
      read("src/app/owner/seasonal-worlds/actions.ts"),
      read("src/app/owner/layout.tsx"),
    ]);
    expect(page).toContain("requireOwner()");
    expect(page).toContain('getAuthenticatorAssuranceLevel()');
    expect(page).toContain('currentLevel !== "aal2"');
    expect(actions).toContain("requireOwner()");
    expect(actions).toContain('currentLevel !== "aal2"');
    expect(actions).toContain("owner_set_seasonal_campaign");
    expect(actions).toContain("owner_set_seasonal_event_override");
    expect(actions).toContain("owner_revoke_seasonal_event_override");
    expect(layout).toContain("<OwnerNavigation/>");
  });

  it("records campaign and override changes through the Owner audit RPC functions", async () => {
    const migration = await read("supabase/migrations/20261203184500_seasonal_control_plane.sql");
    expect(migration).toContain("snoozer.admin_actor(true)");
    expect(migration).toContain("'seasonal.campaign_changed'");
    expect(migration).toContain("'seasonal.override_changed'");
    expect(migration).toContain("'seasonal.override_revoked'");
    expect(migration).toContain("revoke all on snoozer.");
    expect(migration).toContain("enable row level security");
  });

  it("does not permit purchase-based giveaway entry or direct client table access", async () => {
    const migration = await read("supabase/migrations/20261203184500_seasonal_control_plane.sql");
    expect(migration).toContain("purchase_required boolean not null default false check (purchase_required=false)");
    expect(migration).toContain("seasonal_giveaway_entries");
    expect(migration).toContain("from public,anon,authenticated,service_role");
  });

  it("keeps season dates in Europe/London and bounds the override duration", async () => {
    const calendar = await read("src/lib/seasonal-calendar.ts");
    const migration = await read("supabase/migrations/20261203184500_seasonal_control_plane.sql");
    expect(calendar).toContain('"Europe/London"');
    expect(migration).toContain("ends_at-p_starts_at>interval '30 days'");
    expect(migration).toContain("from 'Europe/London'");
    expect(migration).toContain("seasonal_campaigns");
  });
});
