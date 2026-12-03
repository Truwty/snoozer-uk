import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Owner Control Centre 4.0 security and integration contracts", () => {
  it("keeps new workspaces behind the existing Owner shell and command navigation", async () => {
    const layout = await read("src/app/owner/layout.tsx");
    const navigation = await read("src/components/owner-navigation.tsx");
    const palette = await read("src/components/owner-command-palette.tsx");
    expect(layout).toContain("await requireOwner()");
    for (const route of ["/owner/infrastructure","/owner/community","/owner/features","/owner/automations","/owner/preferences"]) {
      expect(navigation).toContain(route);
      expect(palette).toContain(route);
    }
  });

  it("uses RLS, private tables, fixed search paths, Owner AAL2 mutations and explicit grants", async () => {
    const sql = await read("supabase/migrations/20261203070000_owner_control_centre_4_foundations.sql");
    for (const table of ["owner_feature_flags","owner_dashboard_preferences","owner_automation_rules","owner_automation_runs","owner_automation_notifications"]) {
      expect(sql).toContain("alter table snoozer." + table + " enable row level security");
      expect(sql).toContain("revoke all on table snoozer." + table + " from public, anon, authenticated, service_role");
    }
    expect(sql).toContain("snoozer.admin_actor(true)");
    expect(sql).toContain("set search_path = ''");
    expect(sql).toContain("revoke all on function public.owner_feature_flag_set");
    expect(sql).toContain("grant execute on function public.owner_feature_flag_set");
    expect(sql).toContain("snoozer.owner_automation_tick()");
    expect(sql).toContain("owner_dashboard_preferences_set");
    expect(sql).toContain("owner_dashboard_preferences");
    expect(sql).toContain("cron.schedule");
    expect(sql).toContain("to_regnamespace('cron')");
  });

  it("persists whitelisted dashboard preferences behind Owner AAL2 and renders them on the dashboard", async () => {
    const sql = await read("supabase/migrations/20261203070000_owner_control_centre_4_foundations.sql");
    const page = await read("src/app/owner/preferences/page.tsx");
    const action = await read("src/app/owner/preferences/actions.ts");
    const dashboard = await read("src/app/owner/page.tsx");
    expect(sql).toContain("owner_dashboard_preferences_set");
    expect(sql).toContain("snoozer.admin_actor(true)");
    expect(sql).toContain("pinned_paths <@ array");
    expect(action).toContain('client.rpc("owner_dashboard_preferences_set"');
    expect(page).toContain("defaultDays");
    expect(page).toContain("pinnedPaths");
    expect(dashboard).toContain('client.rpc("owner_dashboard_preferences_get")');
    expect(dashboard).toContain("hiddenWidgets.has");
    expect(dashboard).toContain("preferences.pinned_paths.map");
  });

  it("keeps feature-flag evaluation deterministic and fail-closed", async () => {
    const sql = await read("supabase/migrations/20261203070000_owner_control_centre_4_foundations.sql");
    const helper = await read("src/lib/feature-flags.ts");
    expect(sql).toContain("auth.uid()");
    expect(sql).toContain("pg_catalog.md5");
    expect(sql).toContain("return false");
    expect(helper).toContain('client.rpc("snoozer_feature_enabled"');
    expect(helper).toContain("data === true");
  });

  it("limits v1 automations to safe internal notifications", async () => {
    const sql = await read("supabase/migrations/20261203070000_owner_control_centre_4_foundations.sql");
    const action = await read("src/app/owner/automations/actions.ts");
    const page = await read("src/app/owner/automations/page.tsx");
    expect(sql).toContain("owner_automation_notifications");
    expect(sql).toContain("unique(run_id, owner_id)");
    expect(sql).toContain("for update");
    expect(sql).toContain("skip locked");
    expect(action).toContain('client.rpc("owner_automation_create"');
    expect(action).toContain('client.rpc("owner_automation_set_enabled"');
    expect(page).toContain("internal Owner reminders only");
    expect(action).not.toMatch(/\beval\s*\(|child_process|execSync|spawn\s*\(/);
    expect(sql).not.toMatch(/net\.http_post|http_post\s*\(/i);
  });

  it("keeps Render provider access read-only and fixed to the Snoozer service", async () => {
    const provider = await read("src/lib/owner/render-service.ts");
    const page = await read("src/app/owner/infrastructure/page.tsx");
    expect(provider).toContain("RENDER_API_KEY");
    expect(provider).toContain("srv-dbts6jon74is73en2rjg");
    expect(provider).toContain('method: "GET"');
    expect(provider).toContain('redirect: "error"');
    expect(provider).toContain("not_configured");
    expect(page).toContain('client.rpc("owner_cron_jobs_snapshot")');
    expect(provider).not.toMatch(/method:\s*"(POST|PATCH|PUT|DELETE)"/);
  });

  it("uses the existing LIVE Stripe read config without financial mutations", async () => {
    const provider = await read("src/lib/owner/stripe-financial-report.ts");
    const page = await read("src/app/owner/revenue/page.tsx");
    const route = await read("src/app/owner/revenue/export/route.ts");
    expect(provider).toContain("premiumLiveReadConfig()");
    expect(provider).toContain("stripe.subscriptions.list");
    expect(provider).toContain("stripe.invoices.list");
    expect(provider).toContain("stripe.accounts.retrieve");
    expect(page).toContain("Gross invoice amounts paid, before refunds and credit notes");
    expect(route).toContain("await requireOwner()");
    expect(route).not.toMatch(/stripe\.(refunds|subscriptions|invoices|customers)\.(create|update|cancel|del)/i);
  });

  it("keeps unified community pages on existing protected Discord, Yapper and support read models", async () => {
    const page = await read("src/app/owner/community/page.tsx");
    expect(page).toContain("await requireOwner()");
    expect(page).toContain('client.rpc("owner_discord_control_snapshot")');
    expect(page).toContain('client.rpc("owner_yapper_control_snapshot")');
    expect(page).toContain('client.rpc("owner_support_queue"');
  });
});
