import test from "node:test";
import assert from "node:assert/strict";
import { YapperCommunityBot } from "../workers/yapper-bot/community-bot.mjs";
import { HELP_CENTRE_URL } from "../workers/community-links.mjs";

const uuid = n => "71000000-0000-4000-8000-" + String(n).padStart(12, "0");
const serverId = uuid(1);
const botId = uuid(2);

function makeBot(overrides = {}) {
  const sent = [];
  const edited = [];
  const saved = [];
  const api = {
    async send(channelId, content, options) { sent.push({ channelId, content, options }); return Object.prototype.hasOwnProperty.call(overrides, "sendResult") ? overrides.sendResult : { message: { id: uuid(90) } }; },
    async editMessage(channelId, messageId, body) { edited.push({ channelId, messageId, body }); return { id: messageId }; },
    async request() { return []; },
    async addRole(...args) { saved.push(["addRole", ...args]); },
    ...overrides.api,
  };
  const store = {
    async setState(...args) { saved.push(["setState", ...args]); },
    ...overrides.store,
  };
  const bot = new YapperCommunityBot({ serverId, ...overrides.config }, {
    api, store, fetcher: overrides.fetcher, logger: { info() {}, warn() {}, error() {} },
  });
  bot.botUserId = botId;
  bot.resources = overrides.resources ?? {};
  bot.roleIds = overrides.roleIds ?? {};
  bot.stateConfig = overrides.stateConfig ?? {};
  return { bot, api, store, sent, edited, saved };
}

test("a successful panel POST is counted as published when Yapper omits the message ID", async () => {
  const { bot } = makeBot({ sendResult: null });
  bot.api.request = async () => [];
  const result = await bot.upsertPanel(uuid(10), "getting_started", { title: "Getting started" }, []);
  assert.equal(result, "posted");
});

test("panel publisher accepts a nested Yapper message ID response", async () => {
  const { bot } = makeBot();
  const result = await bot.upsertPanel(uuid(10), "faq", { title: "FAQ" }, []);
  assert.equal(result, "posted");
});

test("automatic release changelog contains no GitHub repository or commit URL", async () => {
  const { bot, sent } = makeBot({
    config: { releaseCommit: "abcdef0123456789", repoSlug: "Truwty/snoozer-uk" },
    stateConfig: { last_release_commit: "1111111111111111" },
    resources: { changelog: uuid(11) },
    fetcher: async () => ({ ok: true, async json() { return { commit: { message: "Improve Yapper operations\n\nFix channel reporting." } }; } }),
  });
  await bot.publishReleaseIfChanged();
  assert.equal(sent.length, 1);
  assert.match(sent[0].content, /Improve Yapper operations/);
  assert.doesNotMatch(sent[0].content, /github\.com|Commit:/i);
});

test("roadmap is published once then edited in place on refresh", async () => {
  const { bot, sent, edited, saved } = makeBot({
    resources: { roadmap: uuid(12) },
    fetcher: async () => ({ ok: true, async json() { return { features: [{ title: "Better onboarding", status: "in_progress" }] }; } }),
  });
  await bot.publishRoadmap();
  assert.equal(sent.length, 1);
  assert.match(sent[0].content, /Better onboarding/);
  assert.doesNotMatch(sent[0].content, /github\.com\/Truwty/);
  assert.equal(bot.stateConfig.roadmap_message_id, uuid(90));
  await bot.publishRoadmap();
  assert.equal(sent.length, 1);
  assert.equal(edited.length, 1);
  assert.equal(edited[0].messageId, uuid(90));
  assert.ok(saved.some(item => item[0] === "setState"));
});

test("Yapper panel refresh finds and edits an existing panel inside a data.messages envelope", async () => {
  const existingId = uuid(31);
  const marker = "SNOOZER_YAPPER_PANEL:getting_started:v1";
  const { bot, edited, sent } = makeBot({
    api: {
      async request() {
        return { data: { messages: [{
          id: existingId,
          author_id: botId,
          embeds: [{ footer: { text: "Snoozer · Getting started · " + marker } }],
        }] } };
      },
    },
  });
  const result = await bot.upsertPanel(uuid(32), "getting_started", { title: "Getting started" }, []);
  assert.equal(result, "updated");
  assert.equal(edited.length, 1);
  assert.equal(edited[0].messageId, existingId);
  assert.equal(sent.length, 0);
});

test("Yapper roadmap refresh finds its existing message inside a result.messages envelope", async () => {
  const existingId = uuid(33);
  const marker = "SNOOZER_YAPPER_ROADMAP:v1";
  const { bot, edited, sent } = makeBot({
    resources: { roadmap: uuid(34) },
    stateConfig: {},
    fetcher: async () => ({ ok: true, async json() { return { items: [{ title: "Improve creator discovery", summary: "Better search and filters.", status: "planned" }] }; } }),
    api: {
      async request() {
        return { result: { messages: [{ id: existingId, author_id: botId, content: "🗺️ Snoozer roadmap ||" + marker + "||" }] } };
      },
    },
  });
  await bot.publishRoadmap();
  assert.equal(edited.length, 1);
  assert.equal(edited[0].messageId, existingId);
  assert.equal(sent.length, 0);
});

test("Yapper startup refreshes all existing permanent panels in place", async () => {
  const panelKeys = [
    "getting_started", "member_hub", "rules", "faq", "service_status", "ticket_panel",
    "bot_control", "events", "giveaways", "suggestions", "bug_reports", "polls_votes",
  ];
  const resources = Object.fromEntries(panelKeys.map((key, index) => [key, uuid(100 + index)]));
  resources.bot_logs = uuid(120);
  resources.health_monitor = uuid(121);
  resources.roadmap = uuid(122);
  const existing = new Map(panelKeys.map((key, index) => {
    const marker = "SNOOZER_YAPPER_PANEL:" + key + ":v1";
    return [resources[key], [{
      id: uuid(200 + index),
      author_id: botId,
      embeds: [{ footer: { text: "Snoozer · Existing panel · " + marker } }],
    }]];
  }));
  const { bot, api, store, sent, edited } = makeBot({
    resources,
    fetcher: async () => ({ ok: true, async json() { return { items: [{ title: "Upcoming improvement", status: "planned" }] }; } }),
  });
  api.getMe = async () => ({ id: botId, username: "Snoozer" });
  api.getServer = async () => ({ server: { id: serverId } });
  api.getRoles = async () => roles;
  api.setCommands = async commands => { api.commands = commands; };
  api.request = async path => {
    const match = path.match(/^\/channels\/([0-9a-f-]{36})\/messages\?limit=100$/i);
    return match ? (existing.get(match[1]) ?? []) : [];
  };
  store.getState = async () => ({ event_cursor: "0", config: {} });
  store.getResources = async () => ({ map: resources });
  store.setState = async () => true;

  await bot.start();

  assert.equal(edited.length, 12, "every existing panel should be edited rather than duplicated");
  assert.deepEqual(
    new Set(edited.map(item => item.channelId)),
    new Set(panelKeys.map(key => resources[key])),
  );
  assert.equal(sent.some(item => panelKeys.map(key => resources[key]).includes(item.channelId)), false);
  const helpPanel = edited.find(item => item.channelId === resources.getting_started);
  assert.ok(helpPanel);
  assert.ok(api.commands.some(command => command.name === "snoozer-panels"));
});

test("Yapper FAQ and onboarding panels use the canonical Help Centre URL", async () => {
  const { bot, sent } = makeBot({
    resources: { getting_started: uuid(20), faq: uuid(21) },
  });
  const result = await bot.publishPermanentPanels();
  assert.equal(result.errors.length, 0);
  assert.equal(result.posted, 2);
  const published = JSON.stringify(sent);
  assert.ok(published.includes(HELP_CENTRE_URL));
  assert.equal(published.includes("https://help.snoozer.uk"), false);
});

test("Yapper health reports are sent to both bot-logs and health-monitor", async () => {
  const { bot, sent } = makeBot({ resources: { bot_logs: uuid(13), health_monitor: uuid(14) } });
  await bot.reportHealth("online", "Polling is ready.");
  assert.deepEqual(sent.map(item => item.channelId), [uuid(13), uuid(14)]);
  assert.ok(sent.every(item => item.content.includes("Polling is ready.")));
});

test("member join assigns the default role and sends a welcome message", async () => {
  const { bot, sent, saved } = makeBot({
    resources: { welcome: uuid(15), bot_logs: uuid(13) },
    roleIds: { member: uuid(16) },
  });
  await bot.handleEvent({ id: uuid(18), type: "member_join", data: { server_id: serverId, user_id: uuid(17), username: "New member" } });
  assert.ok(saved.some(item => item[0] === "addRole" && item[3] === uuid(16)));
  assert.ok(sent.some(item => item.channelId === uuid(15) && item.content.includes("Welcome **New member**")));
  assert.ok(sent.some(item => item.channelId === uuid(13) && item.content.includes("Welcomed New member")));
});
