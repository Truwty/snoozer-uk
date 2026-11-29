import test from "node:test";
import assert from "node:assert/strict";
import { runYapperWorker } from "../workers/yapper-bot/worker.mjs";

const serverId = "30000000-0000-4000-8000-000000000001";
const botId = "30000000-0000-4000-8000-000000000002";

test("worker processes an event then persists its cursor to Supabase", async () => {
  const signal = { aborted: false };
  const seen = [];
  const saved = [];
  const api = {
    async pollEvents(cursor) {
      assert.equal(cursor, "0");
      return { events: [{ id: "event-1", type: "test", data: {} }], last: "event-1" };
    },
  };
  const store = {
    async eventSeen(id) { saved.push(["seen", id]); return false; },
    async recordEvent(id, type) { saved.push(["receipt", id, type]); return true; },
    async setState(id, bot, cursor) { saved.push(["cursor", id, bot, cursor]); },
  };
  const bot = {
    botUserId: botId,
    async start() { return { state: { event_cursor: "0", config: {} } }; },
    async handleEvent(event) { seen.push(event.id); signal.aborted = true; },
  };
  await runYapperWorker({
    env: { YAPPER_SERVER_ID: serverId, YAPPER_BOT_TOKEN: "test-token", NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "server-secret" },
    api, store, bot, signal, logger: { info() {}, error() {} },
  });
  assert.deepEqual(seen, ["event-1"]);
  assert.deepEqual(saved, [
    ["seen", "event-1"],
    ["receipt", "event-1", "test"],
    ["cursor", serverId, botId, "event-1"],
  ]);
});

test("worker refuses to run without server-side credentials", async () => {
  await assert.rejects(runYapperWorker({ env: { YAPPER_SERVER_ID: serverId }, logger: { info() {}, error() {} } }), /YAPPER_BOT_TOKEN/);
});
