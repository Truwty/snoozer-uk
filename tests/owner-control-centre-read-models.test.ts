import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Owner Control Centre private read models", () => {
  it("defines the new read models as Owner-checked SECURITY DEFINER functions", async () => {
    const sql = await read("supabase/migrations/20261202170000_owner_control_centre_3_read_models.sql");
    for (const name of [
      "owner_control_centre_dashboard", "owner_discord_control_snapshot",
      "owner_yapper_control_snapshot", "owner_support_queue",
      "owner_revenue_snapshot", "owner_registry_list",
      "owner_identity_search", "owner_user_linked_identities",
      "owner_ticket_search", "owner_attention_inbox",
    ]) {
      expect(sql).toContain("function public." + name);
    }
    expect((sql.match(/security definer/g) ?? []).length).toBeGreaterThanOrEqual(10);
    expect((sql.match(/snoozer\.admin_actor\(false\)/g) ?? []).length).toBeGreaterThanOrEqual(10);
  });

  it("does not widen direct access to private bot, billing or identity tables", async () => {
    const sql = await read("supabase/migrations/20261202170000_owner_control_centre_3_read_models.sql");
    expect(sql).not.toMatch(/grant\s+select[\s\S]{0,100}(discord_bot_|yapper_bot_|entitlement_grants|platform_owners|discord_presence_links|yapper_auth_identities)/i);
    expect(sql).toContain("to authenticated");
    expect(sql).toContain("from public,anon,authenticated,service_role");
  });

  it("keeps support search limited to subjects and external IDs", async () => {
    const sql = await read("supabase/migrations/20261202170000_owner_control_centre_3_read_models.sql");
    const index = sql.indexOf("function public.owner_ticket_search");
    const section = sql.slice(index, sql.indexOf("$function$;", index + 20) + 11);
    expect(section).toContain("subject ilike");
    expect(section).not.toContain("details");
    expect(section).not.toContain("transcript");
  });
});
