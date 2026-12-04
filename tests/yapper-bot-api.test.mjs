import test from "node:test";
import assert from "node:assert/strict";
import { YapperApiClient, YapperApiError, assertUuid } from "../workers/yapper-bot/api.mjs";

const UUID = "10000000-0000-4000-8000-000000000001";

test("Yapper API uses the bot token only in the server-side Authorization header", async () => {
  let observed;
  const api = new YapperApiClient("yb_test_secret", {
    fetcher: async (url, options) => {
      observed = { url: String(url), options };
      return new Response(JSON.stringify({ id: UUID, username: "Snoozer" }), { status: 200 });
    },
  });
  const me = await api.getMe();
  assert.equal(me.id, UUID);
  assert.equal(observed.url, "https://www.yapper.website/api/bot/v1/me");
  assert.equal(observed.options.headers.Authorization, "Bot yb_test_secret");
  assert.equal(observed.options.headers["Content-Type"], undefined);
});

test("Yapper category creation unwraps the documented category response", async () => {
  let request;
  const category = { id: UUID, name: "✦・𝗦𝗧𝗔𝗥𝗧 𝗛𝗘𝗥𝗘" };
  const api = new YapperApiClient("token", {
    fetcher: async (url, options) => {
      request = { url: String(url), options };
      return new Response(JSON.stringify({ category }), { status: 201 });
    },
  });
  assert.deepEqual(await api.createCategory(UUID, category.name), category);
  assert.equal(request.url, "https://www.yapper.website/api/bot/v1/servers/" + UUID + "/categories");
  assert.equal(request.options.method, "POST");
  assert.deepEqual(JSON.parse(request.options.body), { name: category.name });
});

test("Yapper channel creation unwraps the documented channel response", async () => {
  let request;
  const channel = { id: UUID, name: "welcome", kind: "text", category_id: UUID };
  const api = new YapperApiClient("token", {
    fetcher: async (url, options) => {
      request = { url: String(url), options };
      return new Response(JSON.stringify({ channel }), { status: 201 });
    },
  });
  assert.deepEqual(await api.createChannel(UUID, channel.name, "text", UUID), channel);
  assert.equal(request.url, "https://www.yapper.website/api/bot/v1/servers/" + UUID + "/channels");
  assert.equal(request.options.method, "POST");
  assert.deepEqual(JSON.parse(request.options.body), { name: "welcome", kind: "text", category_id: UUID });
});

test("Yapper channel creation retries 429 responses with exponential backoff", async () => {
  let attempts = 0;
  const waits = [];
  const api = new YapperApiClient("token", {
    rateLimitBaseMs: 1_000,
    sleep: async ms => { waits.push(ms); },
    fetcher: async () => {
      attempts += 1;
      if (attempts < 4) {
        return new Response(JSON.stringify({ error: "Slow down, too many channels at once" }), { status: 429 });
      }
      return new Response(JSON.stringify({ channel: { id: UUID, name: "welcome" } }), { status: 201 });
    },
  });
  assert.deepEqual(await api.createChannel(UUID, "welcome", "text", UUID), { id: UUID, name: "welcome" });
  assert.equal(attempts, 4);
  assert.deepEqual(waits, [1_000, 2_000, 4_000]);
});

test("Yapper channel creation honours Retry-After and spaces later channel creations", async () => {
  let attempts = 0;
  const waits = [];
  const api = new YapperApiClient("token", {
    channelCreateIntervalMs: 6_000,
    sleep: async ms => { waits.push(ms); },
    fetcher: async () => {
      attempts += 1;
      if (attempts === 1) return new Response(JSON.stringify({ error: "Slow down" }), {
        status: 429, headers: { "Retry-After": "0.4" },
      });
      return new Response(JSON.stringify({ channel: { id: UUID, name: "welcome" } }), { status: 201 });
    },
  });
  await api.createChannel(UUID, "welcome", "text", UUID);
  await api.createChannel(UUID, "rules", "text", UUID);
  assert.deepEqual(waits, [400, 6_000]);
});

test("Yapper command registration retries transient 5xx responses with bounded backoff", async () => {
  let attempts = 0;
  const waits = [];
  const commands = [{ name: "snoozer-help", description: "Show Snoozer help" }];
  const api = new YapperApiClient("token", {
    rateLimitBaseMs: 1_000,
    sleep: async ms => { waits.push(ms); },
    fetcher: async (_url, options) => {
      attempts += 1;
      assert.equal(options.method, "PUT");
      assert.deepEqual(JSON.parse(options.body), { commands });
      if (attempts < 3) return new Response("Bad Gateway", { status: 502 });
      return new Response(JSON.stringify({ registered: 1 }), { status: 200 });
    },
  });

  assert.deepEqual(await api.setCommands(commands), { registered: 1 });
  assert.equal(attempts, 3);
  assert.deepEqual(waits, [1_000, 2_000]);
});

test("Yapper channel edits use the documented channel endpoint and payload names", async () => {
  let request;
  const api = new YapperApiClient("token", {
    fetcher: async (url, options) => {
      request = { url: String(url), options };
      return new Response("{}", { status: 200 });
    },
  });
  await api.editChannel(UUID, { name: "staff-chat", private: true, role_ids: [UUID], read_only: true, post_role_ids: [UUID], slowmode: 4 });
  assert.equal(request.url, "https://www.yapper.website/api/bot/v1/channels/" + UUID);
  assert.equal(request.options.method, "PATCH");
  assert.deepEqual(JSON.parse(request.options.body), {
    name: "staff-chat", private: true, role_ids: [UUID], read_only: true, post_role_ids: [UUID], slowmode: 4,
  });
});

test("Yapper channel PATCH retries transient 502 responses with bounded backoff", async () => {
  let attempts = 0;
  const waits = [];
  const api = new YapperApiClient("token", {
    rateLimitBaseMs: 1_000,
    sleep: async ms => { waits.push(ms); },
    fetcher: async (_url, options) => {
      attempts += 1;
      assert.equal(options.method, "PATCH");
      if (attempts < 3) return new Response("Bad Gateway", { status: 502 });
      return new Response("{}", { status: 200 });
    },
  });

  await api.editChannel(UUID, { name: "welcome", read_only: true });
  assert.equal(attempts, 3);
  assert.deepEqual(waits, [1_000, 2_000]);
});

test("Yapper DELETE treats a 404 after a transient gateway failure as already deleted", async () => {
  let attempts = 0;
  const waits = [];
  const api = new YapperApiClient("token", {
    rateLimitBaseMs: 1_000,
    channelDeleteIntervalMs: 250,
    sleep: async ms => { waits.push(ms); },
    fetcher: async () => {
      attempts += 1;
      return attempts === 1
        ? new Response("Bad Gateway", { status: 502 })
        : new Response(JSON.stringify({ error: "Channel not found" }), { status: 404 });
    },
  });

  const result = await api.deleteChannel(UUID);
  assert.deepEqual(result, { deleted: false, alreadyMissing: true });
  assert.equal(attempts, 2);
  assert.deepEqual(waits, [1_000]);
});

test("Yapper message pinning uses the documented pin endpoint", async () => {
  let request;
  const api = new YapperApiClient("token", {
    fetcher: async (url, options) => {
      request = { url: String(url), options };
      return new Response(null, { status: 204 });
    },
  });
  await api.pinMessage(UUID, UUID);
  assert.equal(request.url, "https://www.yapper.website/api/bot/v1/channels/" + UUID + "/messages/" + UUID + "/pin");
  assert.equal(request.options.method, "PUT");
  assert.deepEqual(JSON.parse(request.options.body), {});
});

test("Yapper API rejects invalid paths, IDs and oversized messages", async () => {
  const api = new YapperApiClient("token", { fetcher: async () => new Response("{}", { status: 200 }) });
  await assert.rejects(api.request("/../../me"), /Invalid Yapper API path/);
  assert.throws(() => assertUuid("not-a-uuid"), /valid UUID/);
  await assert.rejects(api.send(UUID, "x".repeat(2001)), /2,000 characters/);
});

test("Yapper API reports rejected credentials without hiding the provider status", async () => {
  const api = new YapperApiClient("bad-token", {
    fetcher: async () => new Response(JSON.stringify({ error: "Invalid bot token" }), { status: 401 }),
  });
  await assert.rejects(api.getMe(), error => {
    assert.ok(error instanceof YapperApiError);
    assert.equal(error.status, 401);
    assert.match(error.message, /Invalid bot token/);
    return true;
  });
});

test("Yapper event polling carries the persisted cursor and 25-second long poll", async () => {
  let requestUrl = "";
  const api = new YapperApiClient("token", {
    fetcher: async url => {
      requestUrl = String(url);
      return new Response(JSON.stringify({ events: [], last: "evt-42" }), { status: 200 });
    },
  });
  const response = await api.pollEvents("evt-41");
  assert.equal(response.last, "evt-42");
  const url = new URL(requestUrl);
  assert.equal(url.pathname, "/api/bot/v1/events");
  assert.equal(url.searchParams.get("after"), "evt-41");
  assert.equal(url.searchParams.get("wait"), "25");
});
