import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFile(new URL("../" + path, import.meta.url), "utf8");

describe("Owner community support dispatch", () => {
  it("requires an authenticated Owner AAL2 session to queue a reply", async () => {
    const action = await read("src/app/owner/support/actions.ts");
    expect(action).toContain("await requireOwner()");
    expect(action).toContain('client.rpc("owner_community_dispatch_create"');
    expect(action).toContain('p_action: "reply"');
    const sql = await read("supabase/migrations/20261202173000_owner_community_dispatch.sql");
    expect(sql).toContain("snoozer.admin_actor(true)");
    expect(sql).toContain("community.ticket.reply.queued");
    expect(sql).toContain("unique (actor_id, request_token)");
    expect(sql).toContain("on conflict (actor_id,request_token) do nothing");
    expect(action).toContain("p_request_token: requestToken.data");
  });

  it("restricts queue claims and delivery acknowledgements to the service role", async () => {
    const sql = await read("supabase/migrations/20261202173000_owner_community_dispatch.sql");
    expect(sql).toContain("Worker service role required");
    expect(sql).toContain("grant execute on function public.owner_community_dispatch_claim(text,text,integer) to service_role");
    expect(sql).toContain("grant execute on function public.owner_community_dispatch_finish(uuid,boolean,text,text) to service_role");
    expect(sql).toContain("provider_message_id");
    expect(sql).toContain("attempts>=3");
    expect(sql).toContain("Worker lease expired after the maximum delivery attempts");
    expect(sql).toContain("into v_result");
    expect(sql).not.toContain("return coalesce((");
    expect(sql).toContain("as target_member_id");
    expect(sql).toContain("function public.owner_community_dispatch_recent");
  });

  it("keeps the worker claim's data-modifying CTE at statement top level", async () => {
    const sql = await read("supabase/migrations/20261202174600_fix_owner_dispatch_claim_cte.sql");
    const start = sql.indexOf("create or replace function public.owner_community_dispatch_claim");
    const section = sql.slice(start, sql.indexOf("$function$;", start + 30) + 11);
    expect(section).toContain("with exhausted as");
    expect(section).toContain("exhausted_audit as");
    expect(section).toContain("into v_result");
    expect(section).toContain("cross join audit_guard");
    expect(section).not.toContain("return coalesce((");
  });

  it("keeps bot credentials and delivery inside the existing platform workers", async () => {
    const discord = await read("workers/discord-presence/community-panels.mjs");
    const yapper = await read("workers/yapper-bot/community-bot.mjs");
    const discordStore = await read("workers/discord-presence/discord-store.mjs");
    const yapperStore = await read("workers/yapper-bot/yapper-store.mjs");
    expect(discord).toContain("SNOOZER_OWNER_DISPATCH:");
    expect(yapper).toContain("SNOOZER_OWNER_DISPATCH:");
    expect(discordStore).toContain("owner_community_dispatch_claim");
    expect(yapperStore).toContain("owner_community_dispatch_finish");
    const worker = await read("workers/yapper-bot/worker.mjs");
    expect(worker).toContain("Owner support dispatch polling deferred");
  });

  it("does not claim a reply is sent when it has only been queued", async () => {
    const page = await read("src/app/owner/support/page.tsx");
    expect(page).toContain("Reply queued");
    expect(page).toContain("marked delivered only after the platform confirms a message ID");
    expect(page).toContain("Queue reply · Owner MFA required");
    expect(page).toContain('name="request_token"');
    expect(page).toContain("randomUUID()");
    expect(page).toContain('client.rpc("owner_community_dispatch_recent"');
    expect(page).toContain("Provider confirmed");
    expect(page).toContain("Recent conversation");
  });

  it("restricts dispatch history to the authenticated Owner registry", async () => {
    const sql = await read("supabase/migrations/20261202173000_owner_community_dispatch.sql");
    expect(sql).toContain("function public.owner_community_dispatch_recent");
    expect(sql).toContain("snoozer.admin_actor(false)");
    expect(sql).toContain("grant execute on function public.owner_community_dispatch_recent(integer) to authenticated");
  });
});
