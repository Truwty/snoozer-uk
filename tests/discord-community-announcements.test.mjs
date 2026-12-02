import assert from "node:assert/strict";
import test from "node:test";
import {
  buildDeploymentEmbed,
  buildRoadmapEmbed,
  fetchDeploymentDetails,
  fetchRoadmapDocument,
  resolveRoadmapItems,
} from "../workers/discord-presence/community-announcements.mjs";
import { DiscordCommunityPanels } from "../workers/discord-presence/community-panels.mjs";

const guildId = "1574262035519115284";
const botUserId = "1574262035519115285";
const roadmapChannelId = "1574262035519115286";
const changelogChannelId = "1574262035519115287";
const commitSha = "a".repeat(40);

const roadmap = {
  title: "Snoozer product roadmap",
  description: "Tracked engineering milestones",
  items: [
    { id: "done", category: "website", title: "Profile design expansion", summary: "New profile customisation additions.", status: "complete" },
    { id: "review", category: "discord", title: "Support experience upgrade", summary: "Improve the future support workflow.", status: "in_progress", github: { type: "pull_request", number: 120 } },
    { id: "blocked", category: "website", title: "Live listening status", summary: "Provider approval is still required.", status: "blocked", github: { type: "issue", number: 76 } },
  ],
};

function makeStore() {
  const config = {};
  const calls = [];
  return {
    config,
    calls,
    async getConfig() { return structuredClone(config); },
    async setConfig(_guild, key, value) {
      config[key] = structuredClone(value);
      calls.push({ key, value: structuredClone(value) });
      return true;
    },
  };
}

function makeApi() {
  const calls = [];
  const state = { messageExists: true };
  let nextMessageId = 777777777777777770n;
  return {
    calls,
    state,
    async request(path, options = {}) {
      calls.push({ path, method: options.method ?? "GET", body: structuredClone(options.body ?? {}) });
      if (options.method === "POST" && /\/messages$/.test(path)) {
        return { id: String(nextMessageId++) };
      }
      if (!options.method || options.method === "GET") {
        const message = path.match(/^\/channels\/([0-9]+)\/messages\/([0-9]+)$/);
        if (message && state.messageExists) return { id: message[2] };
        if (message) throw new Error("Discord API GET failed with HTTP 404 (Discord code 10008): Unknown Message");
      }
      if (options.method === "PATCH" && /\/messages\/[0-9]+$/.test(path)) {
        return { id: path.split("/").at(-1) };
      }
      throw new Error("Unexpected Discord API request " + (options.method ?? "GET") + " " + path);
    },
  };
}

test("roadmap source validates and sanitises tracked goals", async () => {
  const document = await fetchRoadmapDocument(async () => new Response(JSON.stringify(roadmap), { status: 200 }));
  assert.equal(document.items.length, 3);
  assert.equal(document.items[1].github.type, "pull_request");
  await assert.rejects(
    fetchRoadmapDocument(async () => new Response(JSON.stringify({ items: [{ id: "duplicate", category: "website", title: "A", summary: "B", status: "planned" }, { id: "duplicate", category: "website", title: "B", summary: "C", status: "planned" }] }), { status: 200 })),
    /duplicate fields/,
  );
});


test("future roadmap rejects milestones without a website or Discord category", async () => {
  const invalid = { ...roadmap, items: [{ ...roadmap.items[0], category: undefined }] };
  await assert.rejects(
    fetchRoadmapDocument(async () => new Response(JSON.stringify(invalid), { status: 200 })),
    /website or Discord category/,
  );
});

test("roadmap status follows merged PRs and completed issues, while retaining blocked goals", async () => {
  const resolved = await resolveRoadmapItems(roadmap, async url => {
    if (url.endsWith("/pulls/120")) return new Response(JSON.stringify({ state: "closed", merged: true, merged_at: "2026-11-29T00:00:00Z" }), { status: 200 });
    if (url.endsWith("/issues/76")) return new Response(JSON.stringify({ state: "open", state_reason: null }), { status: 200 });
    throw new Error("Unexpected GitHub URL");
  });
  assert.equal(resolved.items[1].status, "complete");
  assert.equal(resolved.items[2].status, "blocked");
  const embed = buildRoadmapEmbed(resolved, "2026-11-29T00:00:00.000Z");
  assert.match(embed.description, /2\/3 complete · 67%/);
  assert.match(embed.description, /Live listening status/);
  assert.match(embed.description, /WEBSITE & STUDIO/);
  assert.match(embed.description, /DISCORD COMMUNITY/);
  assert.match(embed.description, /Blocked/);
  assert.deepEqual(embed.fields.slice(0, 2).map(field => field.name), ["Website goals", "Discord goals"]);
});

test("a transient GitHub lookup failure leaves the authored roadmap status intact", async () => {
  const resolved = await resolveRoadmapItems(roadmap, async () => { throw new Error("network unavailable"); });
  assert.equal(resolved.items[1].status, "in_progress");
  assert.equal(resolved.items[2].status, "blocked");
});

test("deployment changelog uses the actual commit message and validates the repository reference", async () => {
  let requested = "";
  const details = await fetchDeploymentDetails(async url => {
    requested = url;
    return new Response(JSON.stringify({
      html_url: "https://github.com/Truwty/snoozer-uk/commit/" + commitSha,
      commit: { message: "Fix Discord announcements\n\nEnsure the deployment posts once.", author: { date: "2026-11-29T05:00:00Z" } },
    }), { status: 200 });
  }, "Truwty/snoozer-uk", commitSha);
  assert.match(requested, /\/commits\//);
  const embed = buildDeploymentEmbed(details);
  assert.match(embed.title, /Fix Discord announcements/);
  assert.match(embed.description, /Ensure the deployment posts once/);
  assert.match(embed.description, /Website changelog/);
  assert.doesNotMatch(embed.description, /View commit/);
  assert.equal(embed.description.includes(details.url), false);
  assert.doesNotMatch(embed.description, new RegExp(commitSha));
  assert.doesNotMatch(embed.footer.text, /commit|[a-f0-9]{7}/i);
  assert.equal(await fetchDeploymentDetails(async () => { throw new Error("must not fetch"); }, "../unsafe", commitSha), null);
});


test("deployment changelog falls back to the public commit patch when the GitHub API is rate-limited", async () => {
  const requests = [];
  const patch = [
    "From " + commitSha + " Mon Sep 17 00:00:00 2001",
    "From: Snoozer Team <noreply@github.com>",
    "Date: Sun, 29 Nov 2026 04:42:45 +0000",
    "Subject: [PATCH] Automate Discord updates and future roadmap",
    "",
    "Add automatic maintenance notices and a future-only product roadmap.",
    "Publish one persistent roadmap post per server.",
    "",
    "---",
    "diff --git a/docs/roadmap.json b/docs/roadmap.json",
  ].join("\n");
  const details = await fetchDeploymentDetails(async url => {
    requests.push(url);
    if (url.includes("api.github.com")) return new Response("rate limit exceeded", { status: 403 });
    if (url.endsWith(".patch")) return new Response(patch, { status: 200 });
    throw new Error("Unexpected URL " + url);
  }, "Truwty/snoozer-uk", commitSha);
  assert.equal(requests.length, 2);
  assert.match(requests[0], /api\.github\.com/);
  assert.match(requests[1], /\.patch$/);
  assert.equal(details.subject, "Automate Discord updates and future roadmap");
  assert.match(details.body, /future-only product roadmap/);
  assert.equal(details.sha, commitSha);
  assert.equal(details.committedAt, "2026-11-29T04:42:45.000Z");
});

test("Discord roadmap sync creates one message and subsequently edits the same message only when content changes", async () => {
  const store = makeStore();
  const api = makeApi();
  const panels = new DiscordCommunityPanels({ guildId, botUserId, repositorySlug: "Truwty/snoozer-uk" }, {
    api,
    store,
    fetcher: async url => {
      if (url === "https://roadmap.example/roadmap.json") return new Response(JSON.stringify(roadmap), { status: 200 });
      if (url.endsWith("/pulls/120")) return new Response(JSON.stringify({ state: "open", merged: false, merged_at: null }), { status: 200 });
      if (url.endsWith("/issues/76")) return new Response(JSON.stringify({ state: "open" }), { status: 200 });
      throw new Error("Unexpected URL " + url);
    },
    roadmapUrl: "https://roadmap.example/roadmap.json",
    logger: { info() {}, warn() {}, error() {} },
  });
  panels.resources.roadmap = roadmapChannelId;
  const first = await panels.syncRoadmap();
  assert.equal(first.updated, true);
  assert.equal(api.calls.filter(call => call.method === "POST").length, 1);
  const messageId = store.config.roadmap_message.message_id;
  assert.ok(messageId);

  const second = await panels.syncRoadmap();
  assert.equal(second.updated, false);
  assert.equal(api.calls.filter(call => call.method === "POST").length, 1);
  assert.equal(api.calls.filter(call => call.method === "PATCH").length, 0);

  const changedRoadmap = structuredClone(roadmap);
  changedRoadmap.items[1].summary = "A revised milestone summary.";
  panels.fetcher = async url => {
    if (url === "https://roadmap.example/roadmap.json") return new Response(JSON.stringify(changedRoadmap), { status: 200 });
    if (url.endsWith("/pulls/120")) return new Response(JSON.stringify({ state: "open", merged: false }), { status: 200 });
    if (url.endsWith("/issues/76")) return new Response(JSON.stringify({ state: "open" }), { status: 200 });
    throw new Error("Unexpected URL " + url);
  };
  const third = await panels.syncRoadmap();
  assert.equal(third.updated, true);
  assert.equal(api.calls.at(-1).method, "PATCH");
  assert.match(api.calls.at(-1).path, new RegExp(messageId + "$"));
});


test("roadmap sync recreates a previously stored message if a moderator deletes it", async () => {
  const store = makeStore();
  const api = makeApi();
  const panels = new DiscordCommunityPanels({ guildId, botUserId, repositorySlug: "Truwty/snoozer-uk" }, {
    api,
    store,
    fetcher: async url => {
      if (url === "https://roadmap.example/roadmap.json") return new Response(JSON.stringify(roadmap), { status: 200 });
      if (url.endsWith("/pulls/120")) return new Response(JSON.stringify({ state: "open", merged: false }), { status: 200 });
      if (url.endsWith("/issues/76")) return new Response(JSON.stringify({ state: "open" }), { status: 200 });
      throw new Error("Unexpected URL " + url);
    },
    roadmapUrl: "https://roadmap.example/roadmap.json",
    logger: { info() {}, warn() {}, error() {} },
  });
  panels.resources.roadmap = roadmapChannelId;
  const first = await panels.syncRoadmap();
  assert.equal(first.updated, true);
  const originalMessageId = first.messageId;
  api.state.messageExists = false;
  const recreated = await panels.syncRoadmap();
  assert.equal(recreated.updated, true);
  assert.notEqual(recreated.messageId, originalMessageId);
  assert.equal(api.calls.filter(call => call.method === "POST").length, 2);
  assert.equal(store.config.roadmap_message.message_id, recreated.messageId);
});

test("permanent panels reject action rows that exceed Discord component limits", async () => {
  const panels = new DiscordCommunityPanels({ guildId, botUserId }, {
    api: { async request() { throw new Error("Discord API must not be called for invalid components"); } },
    store: makeStore(),
  });
  await assert.rejects(
    panels.upsertPanel(changelogChannelId, "invalid", { title: "Invalid panel" }, [
      { type: 1, components: Array.from({ length: 6 }, (_, index) => ({ type: 2, custom_id: "test:" + index })) },
    ]),
    /between one and five components/,
  );
});

test("duplicate deployment cleans the existing changelog post of commit links and hashes", async () => {
  const store = makeStore();
  store.config.release_announcement = {
    last_commit: commitSha,
    message_id: "1576460714187427921",
    published_at: "2026-11-29T04:52:03.737Z",
  };
  const existingEmbed = {
    title: "Snoozer update · Automate Discord updates",
    description: [
      "Add automatic maintenance notices.",
      "[View commit](https://github.com/Truwty/snoozer-uk/commit/" + commitSha + ")",
      "[Website changelog](https://snoozer.uk/help/changelog)",
    ].join("\n\n"),
    footer: { text: "Automated deployment · " + commitSha.slice(0, 7) },
  };
  const calls = [];
  const api = {
    async request(path, options = {}) {
      calls.push({ path, method: options.method ?? "GET", body: options.body ?? null });
      if (!options.method || options.method === "GET") return { id: store.config.release_announcement.message_id, embeds: [existingEmbed] };
      if (options.method === "PATCH") return { id: store.config.release_announcement.message_id };
      throw new Error("Unexpected Discord API method " + options.method);
    },
  };
  const panels = new DiscordCommunityPanels({
    guildId,
    botUserId,
    repositorySlug: "Truwty/snoozer-uk",
    deployedCommit: commitSha,
  }, {
    api,
    store,
    fetcher: async () => { throw new Error("A duplicate deployment must not fetch or publish a new message."); },
    logger: { info() {}, warn() {}, error() {} },
  });
  panels.resources.changelog = changelogChannelId;

  assert.equal(await panels.announceDeployment(), false);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].method, "GET");
  assert.equal(calls[1].method, "PATCH");
  assert.equal(calls.some(call => call.method === "POST"), false);
  const updated = calls[1].body.embeds[0];
  assert.doesNotMatch(updated.description, /View commit/);
  assert.equal(updated.description.includes("https://github.com/Truwty/snoozer-uk/commit/"), false);
  assert.doesNotMatch(updated.description, new RegExp(commitSha));
  assert.match(updated.description, /Website changelog/);
  assert.equal(updated.footer.text, "Automated deployment");
});

test("deployment announcement is posted once per Render commit", async () => {
  const store = makeStore();
  const api = makeApi();
  let commitRequests = 0;
  const panels = new DiscordCommunityPanels({
    guildId,
    botUserId,
    repositorySlug: "Truwty/snoozer-uk",
    deployedCommit: commitSha,
    communityAnnouncementsEnabled: true,
  }, {
    api,
    store,
    fetcher: async () => {
      commitRequests += 1;
      return new Response(JSON.stringify({
        html_url: "https://github.com/Truwty/snoozer-uk/commit/" + commitSha,
        commit: { message: "Release Snoozer\n\nShip the new Studio features.", author: { date: "2026-11-29T05:00:00Z" } },
      }), { status: 200 });
    },
    logger: { info() {}, warn() {}, error() {} },
  });
  panels.resources.changelog = changelogChannelId;
  panels.communityAnnouncementsEnabled = true;
  const centralCalls = [];
  store.createCommunityAnnouncement = async input => {
    centralCalls.push(input);
    return "30000000-0000-4000-8000-000000000321";
  };
  assert.equal(await panels.announceDeployment(), true);
  assert.equal(await panels.announceDeployment(), false);
  assert.equal(commitRequests, 1);
  assert.equal(api.calls.filter(call => call.method === "POST").length, 0);
  assert.equal(centralCalls.length, 1);
  assert.equal(centralCalls[0].sourceEventKey, "release:" + commitSha);
  assert.deepEqual(centralCalls[0].destinations, ["website", "discord", "yapper"]);
  assert.equal(store.config.release_announcement.last_commit, commitSha);
});


test("getting-started and Member Hub panels explain roles and link members to the correct channels", async () => {
  const ids = {
    getting_started: "1574262035519115901",
    member_hub: "1574262035519115902",
    rules: "1574262035519115903",
    announcements: "1574262035519115904",
    general: "1574262035519115905",
    introductions: "1574262035519115906",
    creator_showcase: "1574262035519115907",
    suggestions: "1574262035519115908",
    bug_reports: "1574262035519115909",
    ticket_panel: "1574262035519115910",
    help_centre: "1574262035519115911",
    events: "1574262035519115912",
    service_status: "1574262035519115913",
    role_member: "1574262035519115914",
    role_premium: "1574262035519115915",
    role_creator: "1574262035519115916",
    role_booster: "1574262035519115917",
    role_notify_updates: "1574262035519115918",
    role_notify_events: "1574262035519115919",
    role_notify_giveaways: "1574262035519115920",
  };
  const posts = [];
  const panels = new DiscordCommunityPanels({ guildId, botUserId, applicationId: "1574262035519115288" }, {
    api: { async request(path, options = {}) {
      if (path.endsWith("/messages?limit=100")) return [];
      if (options.method === "POST" && path.startsWith("/channels/")) {
        posts.push({ path, body: structuredClone(options.body) });
        return { id: "1574262035519115921" };
      }
      throw new Error("unexpected Discord request " + path);
    } },
    store: {
      async getResources() { return { map: ids }; },
      async getConfig() { return {}; },
    },
  });
  const result = await panels.publishPermanentPanels();
  assert.equal(result.errors.length, 0);
  const start = posts.find(post => post.path === "/channels/" + ids.getting_started + "/messages");
  assert.ok(start, "the first-visit panel is published in #getting-started");
  const guide = start.body.embeds[0];
  const guideText = [guide.description, ...guide.fields.map(field => field.value)].join("\n");
  for (const channelId of [ids.rules, ids.announcements, ids.member_hub, ids.introductions, ids.general, ids.creator_showcase, ids.suggestions, ids.bug_reports, ids.ticket_panel, ids.help_centre, ids.events, ids.service_status]) {
    assert.ok(guideText.includes("<#" + channelId + ">"), "guide links to registered channel " + channelId);
  }
  for (const roleId of [ids.role_member, ids.role_premium, ids.role_creator, ids.role_booster, ids.role_notify_updates, ids.role_notify_events, ids.role_notify_giveaways]) {
    assert.ok(guideText.includes("<@&" + roleId + ">"), "guide explains registered role " + roleId);
  }
  assert.ok(guide.fields.some(field => field.name === "Roles at a glance"));
  assert.ok(guide.fields.some(field => field.name === "Find the right channel"));
  const customIds = start.body.components.flatMap(row => row.components).filter(component => component.custom_id).map(component => component.custom_id);
  assert.ok(customIds.includes("member:roles"), "the guide exposes self-service notification controls");
  assert.ok(customIds.includes("member:profile"), "the guide exposes account self-service");
  assert.ok(customIds.includes("ticket:start"), "the guide exposes private support");
  const hub = posts.find(post => post.path === "/channels/" + ids.member_hub + "/messages");
  assert.ok(hub, "the Member Hub panel is also refreshed");
  assert.match(hub.body.embeds[0].description, /without needing a staff member/i);
  assert.match(hub.body.embeds[0].fields.map(field => field.value).join("\n"), /optional.*roles/i);
});

test("notification role selector preselects the roles a member already has", async () => {
  const userId = "1574262035519115930";
  const roleIds = {
    notify_updates: "1574262035519115931",
    notify_events: "1574262035519115932",
    notify_giveaways: "1574262035519115933",
  };
  let response;
  const panels = new DiscordCommunityPanels({ guildId, botUserId, applicationId: "1574262035519115288" }, {
    api: { async request(path) {
      assert.equal(path, "/guilds/" + guildId + "/members/" + userId);
      return { roles: [roleIds.notify_updates, roleIds.notify_giveaways, "1574262035519115934"] };
    } },
    store: { async recordInteraction() { return true; } },
  });
  panels.roleIds = roleIds;
  panels.defer = async () => true;
  panels.reply = async (_interaction, payload) => { response = payload; return true; };
  await panels.handle({
    guild_id: guildId,
    application_id: "1574262035519115288",
    type: 3,
    id: "1574262035519115935",
    token: "test-interaction-token",
    member: { user: { id: userId }, roles: [] },
    data: { custom_id: "member:roles" },
  });
  const options = response.components[0].components[0].options;
  assert.deepEqual(options.map(option => option.default), [true, false, true]);
  assert.match(response.content, /current choices are pre-selected/i);
});

test("deployment announcements remain disabled outside the configured Render repository deployment", async () => {
  const store = makeStore();
  const api = makeApi();
  const panels = new DiscordCommunityPanels({ guildId, botUserId }, { api, store });
  assert.equal(await panels.announceDeployment(), false);
  assert.equal(api.calls.length, 0);
});


test("linked Discord accounts that are not guild members are marked as no-role and do not block baseline import", async () => {
  const userId = "1574262035519115299";
  const roleId = "1574262035519115300";
  const imported = [];
  const warnings = [];
  const infos = [];
  const store = {
    async claimCommunityPreferenceSync() { return []; },
    async communityNotificationPreferenceBaselineTargets(provider, limit) {
      assert.equal(provider, "discord");
      assert.equal(limit, 20);
      return [{ provider_user_id: userId, category: "updates" }];
    },
    async setCommunityPreferenceFromProvider(provider, externalId, category, enabled) {
      imported.push({ provider, externalId, category, enabled });
      return true;
    },
  };
  const api = {
    async request(path) {
      assert.equal(path, "/guilds/" + guildId + "/members/" + userId);
      throw new Error("Discord API GET " + path + " failed with HTTP 404 (Discord code 10007): Unknown Member");
    },
  };
  const panels = new DiscordCommunityPanels({
    guildId, botUserId, applicationId: "1574262035519115290",
    communityAnnouncementsEnabled: true,
  }, {
    api, store,
    logger: {
      info(...args) { infos.push(args.join(" ")); },
      warn(...args) { warnings.push(args.join(" ")); },
      error() {},
    },
  });
  panels.roleIds.notify_updates = roleId;

  await panels.flushCommunityPreferenceSync();

  assert.deepEqual(imported, [{
    provider: "discord", externalId: userId, category: "updates", enabled: false,
  }]);
  assert.equal(warnings.length, 0);
  assert.match(infos[0], /not in this server/);
});
