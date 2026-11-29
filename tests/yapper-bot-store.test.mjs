import test from "node:test";
import assert from "node:assert/strict";
import { YapperStore } from "../workers/yapper-bot/yapper-store.mjs";

const serverId = "40000000-0000-4000-8000-000000000001";

test("Yapper store calls the private public-schema RPC using only the server-side service key", async () => {
  let request;
  const store = new YapperStore({ url: "https://snoozer.supabase.co", serviceKey: "service-role-secret" }, {
    fetcher: async (url, options) => {
      request = { url: String(url), options };
      return new Response(JSON.stringify({ server_id: serverId, event_cursor: "10", config: {} }), { status: 200 });
    },
  });
  const state = await store.getState(serverId);
  assert.equal(state.event_cursor, "10");
  assert.equal(request.url, "https://snoozer.supabase.co/rest/v1/rpc/yapper_bot_state_get");
  assert.equal(request.options.headers.Authorization, "Bearer service-role-secret");
  assert.equal(request.options.headers["Content-Profile"], "public");
  assert.deepEqual(JSON.parse(request.options.body), { p_server_id: serverId });
});

test("Yapper store rejects missing server credentials and exposes safe RPC error context", async () => {
  assert.throws(() => new YapperStore({ url: "", serviceKey: "" }), /not configured/);
  const store = new YapperStore({ url: "https://snoozer.supabase.co", serviceKey: "secret" }, {
    fetcher: async () => new Response(JSON.stringify({ code: "P0001", message: "Invalid Yapper ticket" }), { status: 400 }),
  });
  await assert.rejects(store.ticketQueue(serverId), /P0001 · Invalid Yapper ticket/);
});

test("announcement queue RPCs use the persisted server id and result state", async () => {
  const calls = [];
  const store = new YapperStore({ url: "https://snoozer.supabase.co", serviceKey: "secret" }, {
    fetcher: async (url, options) => {
      calls.push({ path: new URL(String(url)).pathname, body: JSON.parse(options.body) });
      return new Response(JSON.stringify([]), { status: 200 });
    },
  });
  await store.claimAnnouncements(serverId, 5);
  await store.finishAnnouncement("40000000-0000-4000-8000-000000000002", true);
  assert.deepEqual(calls.map(item => item.path.split("/").at(-1)), [
    "yapper_bot_announcement_claim", "yapper_bot_announcement_finish",
  ]);
  assert.equal(calls[0].body.p_server_id, serverId);
  assert.equal(calls[0].body.p_limit, 5);
  assert.equal(calls[1].body.p_success, true);
});


test("event receipt lookup provides replay protection using the persisted event ID", async () => {
  let request;
  const store = new YapperStore({ url: "https://snoozer.supabase.co", serviceKey: "secret" }, {
    fetcher: async (url, options) => {
      request = { path: new URL(String(url)).pathname, body: JSON.parse(options.body) };
      return new Response("true", { status: 200 });
    },
  });
  assert.equal(await store.eventSeen("event-abc"), true);
  assert.equal(request.path.split("/").at(-1), "yapper_bot_event_seen");
  assert.deepEqual(request.body, { p_event_id: "event-abc" });
});
