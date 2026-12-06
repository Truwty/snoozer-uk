import test from "node:test";
import assert from "node:assert/strict";
import { YapperCommunityBot, extractYapperMemberRoleIds } from "../workers/yapper-bot/community-bot.mjs";
import { YAPPER_ROLE_LAYOUT, YAPPER_BOT_ROLE_NAME, YAPPER_SERVER_LAYOUT } from "../workers/yapper-bot/layout.mjs";

const uuid = n => "20000000-0000-4000-8000-" + String(n).padStart(12, "0");
const serverId = uuid(900);
const roles = YAPPER_ROLE_LAYOUT.map((role, index) => ({ id: uuid(index + 1), name: role.name }));
roles.push({ id: uuid(99), name: YAPPER_BOT_ROLE_NAME });

test("member role extraction accepts Yapper response envelopes and role objects", () => {
  const expected = uuid(99);
  assert.deepEqual([...extractYapperMemberRoleIds({ id: uuid(77), roles: [expected] })], [expected]);
  assert.deepEqual([...extractYapperMemberRoleIds({ member: { id: uuid(77), roles: [expected] } })], [expected]);
  assert.deepEqual([...extractYapperMemberRoleIds({ data: { member: { id: uuid(77), roles: [{ id: expected.toUpperCase() }] } } })], [expected]);
  assert.deepEqual([...extractYapperMemberRoleIds({ data: { id: uuid(77), role_ids: [expected] } })], [expected]);
  assert.deepEqual([...extractYapperMemberRoleIds({ data: { id: uuid(77), roles: null } })], []);
});
test("first setup creates eight categories, 42 channels and registers 19 role mappings", async () => {
  const categories = [];
  const channels = [];
  const api = {
    async getRoles() { return roles; },
    async getChannels() { return { categories: [...categories], channels: [...channels] }; },
    async getMember(_server, user) { return { data: { member: { id: user, roles: [{ id: uuid(99) }] } } }; },
    async createCategory(_server, name) { const item = { id: uuid(100 + categories.length), name }; categories.push(item); return item; },
    async createChannel(_server, name, kind, categoryId) { const item = { id: uuid(200 + channels.length), name, type: kind, category_id: categoryId }; channels.push(item); return item; },
    async editChannel(channelId, body) { const item = channels.find(channel => channel.id === channelId); Object.assign(item, body); return item; },
    async send(channelId, content, options) { return { id: uuid(999), channelId, content, options }; },
  };
  let savedResources = [];
  const store = {
    async getResources() { return { map: {} }; },
    async saveBackup() { return uuid(888); },
    async pruneBackups() { return 0; },
    async registerResources(_server, items) { savedResources = items; return true; },
  };
  const bot = new YapperCommunityBot({ serverId }, { api, store, logger: { info() {}, warn() {}, error() {} } });
  bot.botUserId = uuid(77);
  const result = await bot.setup(uuid(78));
  assert.equal(result.categoryCount, 8);
  assert.equal(result.channelCount, 42);
  assert.equal(result.roleCount, 18);
  assert.equal(categories.length, 8);
  assert.equal(channels.length, 42);
  assert.equal(savedResources.filter(item => item.resource_type === "role").length, 19);
  assert.equal(savedResources.filter(item => item.resource_type === "category").length, 9);
  assert.equal(savedResources.filter(item => item.resource_type === "text" || item.resource_type === "voice").length, 42);
  assert.equal(channels.find(item => item.name.includes("staff-chat")).private, true);
  assert.equal(channels.find(item => item.name.includes("general")).private, false);
  assert.ok(YAPPER_SERVER_LAYOUT.every(category => categories.some(item => item.name === category.name)));
});

test("setup resumes from existing categories and channels after a partial run", async () => {
  const categories = YAPPER_SERVER_LAYOUT.slice(0, 2).map((item, index) => ({
    id: uuid(300 + index), name: item.name,
  }));
  const existingChannels = [
    ...YAPPER_SERVER_LAYOUT[0].channels.map(item => ({ definition: item, category: categories[0] })),
    ...YAPPER_SERVER_LAYOUT[1].channels.slice(0, 4).map(item => ({ definition: item, category: categories[1] })),
  ];
  const channels = existingChannels.map(({ definition, category }, index) => ({
    id: uuid(400 + index), name: definition.name, type: definition.kind, category_id: category.id,
  }));
  let categoryCreates = 0;
  let channelCreates = 0;
  const api = {
    async getRoles() { return roles; },
    async getChannels() { return { categories: [...categories], channels: [...channels] }; },
    async getMember(_server, user) { return { roles: [uuid(99)] }; },
    async createCategory(_server, name) {
      categoryCreates += 1;
      const item = { id: uuid(100 + categories.length), name };
      categories.push(item);
      return item;
    },
    async createChannel(_server, name, kind, categoryId) {
      channelCreates += 1;
      const item = { id: uuid(200 + channels.length), name, type: kind, category_id: categoryId };
      channels.push(item);
      return item;
    },
    async editChannel(channelId, body) {
      const item = channels.find(channel => channel.id === channelId);
      Object.assign(item, body);
      return item;
    },
    async send() { return { id: uuid(999) }; },
  };
  const store = {
    async getResources() { return { map: {} }; },
    async saveBackup() { return uuid(888); },
    async pruneBackups() { return 0; },
    async registerResources() { return true; },
  };
  const bot = new YapperCommunityBot({ serverId }, { api, store, logger: { info() {}, warn() {}, error() {} } });
  bot.botUserId = uuid(77);
  const result = await bot.setup(uuid(78));

  assert.equal(result.categoryCount, 8);
  assert.equal(result.channelCount, 42);
  assert.equal(categories.length, 8);
  assert.equal(channels.length, 42);
  assert.equal(categoryCreates, 6);
  assert.equal(channelCreates, 32);
  assert.equal(channels.filter(item => existingChannels.some(existing => existing.definition.name === item.name)).length, 10);
  assert.equal(result.created.includes("✦・𝗦𝗧𝗔𝗥𝗧 𝗛𝗘𝗥𝗘"), false);
  assert.equal(result.created.includes("👋・welcome"), false);
  assert.equal(result.created.includes("🛠️・maintenance-log"), false);
});

test("setup refuses to create channels before required manual roles and bot assignment exist", async () => {
  const api = {
    async getRoles() { return []; },
    async getChannels() { return { categories: [], channels: [] }; },
    async getMember() { return { roles: [] }; },
  };
  const store = { async saveBackup() { return uuid(888); }, async pruneBackups() {}, async getResources() { return { map: {} }; } };
  const bot = new YapperCommunityBot({ serverId }, { api, store, logger: { info() {}, warn() {}, error() {} } });
  bot.botUserId = uuid(77);
  await assert.rejects(bot.setup(uuid(78)), /Create these roles in Yapper first/);
});


test("worker startup maps manual roles before the first setup command is used", async () => {
  const api = {
    async getMe() { return { id: uuid(77), username: "Snoozer Bot" }; },
    // Yapper can wrap server details instead of returning a top-level id.
    async getServer() { return { server: { id: serverId, name: "Snoozer" } }; },
    async getRoles() { return roles; },
    async setCommands(commands) { this.commands = commands; },
  };
  const store = {
    async getState() { return { event_cursor: "start-0", config: {} }; },
    async getResources() { return { map: {} }; },
    async setState() { return true; },
  };
  const bot = new YapperCommunityBot({ serverId }, { api, store, logger: { info() {}, warn() {}, error() {} } });
  await bot.start();
  assert.equal(bot.roleIds.admin, uuid(1));
  assert.equal(bot.roleIds.bot, uuid(99));
  assert.ok(api.commands.some(command => command.name === "snoozer-setup"));
});

test("slow startup panel refresh does not block Yapper online readiness", async () => {
  let panelRefreshStarted = false;
  const api = {
    async getMe() { return { id: uuid(77), username: "Snoozer Bot" }; },
    async setCommands() { return true; },
    async getServer() { return { server: { id: serverId, name: "Snoozer" } }; },
    async getRoles() { return roles; },
    request() {
      panelRefreshStarted = true;
      return new Promise(() => {});
    },
  };
  const store = {
    async getState() { return { event_cursor: "start-0", config: {} }; },
    async getResources() { return { map: { getting_started: uuid(501) } }; },
    async setState() { return true; },
  };
  const bot = new YapperCommunityBot({ serverId }, {
    api, store, logger: { info() {}, warn() {}, error() {} },
  });
  bot.publishRoadmap = async () => false;

  await bot.start();

  assert.equal(panelRefreshStarted, true);
  assert.equal(bot.roleIds.admin, uuid(1));
  assert.ok(bot.startupPanelRefresh instanceof Promise);
});

test("maintenance announcements are delivered to their mapped channel and acknowledged", async () => {
  const sent = [];
  const finished = [];
  const api = { async send(channel, message) { sent.push({ channel, message }); } };
  const store = {
    async claimAnnouncements() { return [{ id: uuid(70), channel_key: "maintenance_log", title: "Maintenance complete", body: "Snoozer is available." }]; },
    async finishAnnouncement(id, success) { finished.push([id, success]); },
  };
  const bot = new YapperCommunityBot({ serverId }, { api, store, logger: { info() {}, warn() {}, error() {} } });
  bot.resources = { maintenance_log: uuid(71) };
  assert.equal(await bot.flushAnnouncements(), 1);
  assert.equal(sent[0].channel, uuid(71));
  assert.match(sent[0].message, /Maintenance complete/);
  assert.deepEqual(finished, [[uuid(70), true]]);
});


test("event hosts can publish dated events to the event channel and Supabase", async () => {
  const sent = [];
  const stored = [];
  const api = { async send(channel, content) { sent.push({ channel, content }); return { id: uuid(701) }; } };
  const store = { async createSubmission(input) { stored.push(input); return { id: uuid(702) }; } };
  const bot = new YapperCommunityBot({ serverId }, { api, store, logger: { info() {}, warn() {}, error() {} } });
  bot.roleIds = { event_host: uuid(50) };
  bot.resources = { events: uuid(51) };
  bot.hasRole = async (_user, rolesWanted) => rolesWanted.includes("event_host");
  const event = { author_id: uuid(52), channel_id: uuid(53) };
  const scheduledAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  await bot.createEvent(event, "Creator Q&A | " + scheduledAt + " | A live community question and answer session for Snoozer creators.");
  assert.equal(stored[0].kind, "event");
  assert.equal(stored[0].metadata.scheduled_at, scheduledAt);
  assert.equal(sent[0].channel, uuid(51));
  assert.match(sent[0].content, /Creator Q&A/);
  assert.equal(sent[1].channel, uuid(53));
  assert.match(sent[1].content, /published and recorded/);
});

test("the open-a-ticket channel remains writable for member commands", () => {
  const panel = YAPPER_SERVER_LAYOUT.find(category => category.key === "support").channels.find(channel => channel.key === "ticket_panel");
  assert.equal(panel.mode, "chat");
});

test("configured Yapper owner bypasses admin and staff role checks", async () => {
  const ownerId = "449268b6-0d22-4e26-81ff-fd54e2b02418";
  const bot = new YapperCommunityBot({ serverId, ownerId }, {
    api: {}, store: {}, logger: { info() {}, warn() {}, error() {} },
  });
  bot.hasRole = async () => {
    throw new Error("Owner override should not need a server role.");
  };
  const ownerEvent = { author_id: ownerId.toUpperCase() };
  assert.equal(await bot.requireAdmin(ownerEvent), ownerId.toUpperCase());
  assert.equal(await bot.requireStaff(ownerEvent), ownerId.toUpperCase());
});

test("configured Yapper owner does not grant admin access to other members", async () => {
  const ownerId = "449268b6-0d22-4e26-81ff-fd54e2b02418";
  const otherMember = "549268b6-0d22-4e26-81ff-fd54e2b02418";
  const bot = new YapperCommunityBot({ serverId, ownerId }, {
    api: {}, store: {}, logger: { info() {}, warn() {}, error() {} },
  });
  bot.hasRole = async () => false;
  await assert.rejects(bot.requireAdmin({ author_id: otherMember }), /Only Snoozer Admins/);
  await assert.rejects(bot.requireStaff({ author_id: otherMember }), /restricted to Snoozer staff/);
});

test("hasRole handles wrapped Yapper member responses and role objects", async () => {
  const userId = uuid(600);
  const bot = new YapperCommunityBot({ serverId }, {
    api: {
      async getMember() {
        return { data: { member: { id: userId, roles: [{ id: uuid(1).toUpperCase() }] } } };
      },
    },
    store: {},
    logger: { info() {}, warn() {}, error() {} },
  });
  bot.roleIds = { admin: uuid(1) };
  assert.equal(await bot.hasRole(userId, ["admin"]), true);
});

test("setup backs up first, deletes every other channel and preserves its invoking channel", async () => {
  const keep = { id: uuid(600), name: "setup-command-room", type: "text", category_id: null };
  const oldChannels = [
    keep,
    { id: uuid(601), name: "old-general", type: "text", category_id: null },
    { id: uuid(602), name: "old-voice", type: "voice", category_id: null },
  ];
  const channels = [...oldChannels];
  const categories = [];
  const deleted = [];
  let backupSnapshot = null;
  let registered = [];
  const api = {
    async getRoles() { return roles; },
    async getChannels() { return { categories: [...categories], channels: [...channels] }; },
    async getMember(_server, user) { return { roles: [uuid(99)] }; },
    async deleteChannel(id) {
      deleted.push(id);
      const index = channels.findIndex(item => item.id === id);
      if (index >= 0) channels.splice(index, 1);
      return { deleted: true };
    },
    async createCategory(_server, name) {
      const item = { id: uuid(100 + categories.length), name };
      categories.push(item);
      return item;
    },
    async createChannel(_server, name, kind, categoryId) {
      const item = { id: uuid(200 + channels.length), name, type: kind, category_id: categoryId };
      channels.push(item);
      return item;
    },
    async editChannel(id, config) {
      const item = channels.find(channel => channel.id === id);
      Object.assign(item, config);
      return item;
    },
    async send() { return { id: uuid(999) }; },
  };
  const store = {
    async getResources() { return { map: {} }; },
    async saveBackup(_server, _actor, snapshot) {
      backupSnapshot = snapshot;
      return uuid(888);
    },
    async pruneBackups() { return 0; },
    async registerResources(_server, items) { registered = items; return true; },
  };
  const bot = new YapperCommunityBot({ serverId }, { api, store, logger: { info() {}, warn() {}, error() {} } });
  bot.botUserId = uuid(77);

  const result = await bot.setup(uuid(78), { preserveChannelId: keep.id });

  assert.deepEqual(deleted, [uuid(601), uuid(602)]);
  assert.deepEqual(backupSnapshot.channels.map(item => item.id), oldChannels.map(item => item.id));
  assert.ok(channels.some(item => item.id === keep.id));
  assert.equal(channels.length, 43);
  assert.equal(categories.length, 8);
  assert.equal(result.deletedChannelCount, 2);
  assert.equal(result.channelCount, 42);
  assert.equal(registered.filter(item => item.resource_type === "text" || item.resource_type === "voice").length, 42);
});

test("setup stops and reports partial progress when Yapper pauses destructive actions", async () => {
  const keep = { id: uuid(600), name: "setup-command-room", type: "text" };
  const oldChannels = [
    keep,
    { id: uuid(601), name: "old-general", type: "text" },
    { id: uuid(602), name: "old-voice", type: "voice" },
    { id: uuid(603), name: "old-support", type: "text" },
  ];
  let deleteAttempts = 0;
  const api = {
    async getRoles() { return roles; },
    async getChannels() { return { categories: [], channels: [...oldChannels] }; },
    async getMember() { return { roles: [uuid(99)] }; },
    async deleteChannel(id) {
      deleteAttempts += 1;
      if (deleteAttempts === 2) {
        const error = new Error(
          "Yapper API DELETE /channels/" + id
          + " returned HTTP 400: You're paused from deleting, kicking, banning and timing people out here for a bit. The owner has been told.",
        );
        error.status = 400;
        throw error;
      }
      return { deleted: true };
    },
  };
  const store = {
    async getResources() { return { map: {} }; },
    async saveBackup() { return uuid(888); },
    async pruneBackups() {},
  };
  const bot = new YapperCommunityBot({ serverId }, {
    api, store, logger: { info() {}, warn() {}, error() {} },
  });
  bot.botUserId = uuid(77);

  await assert.rejects(
    bot.setup(uuid(78), { preserveChannelId: keep.id }),
    /Yapper has temporarily paused destructive actions.*1 channel\(s\) were deleted.*layout rebuilding did not start/i,
  );
  assert.equal(deleteAttempts, 2);
});

test("setup refuses to delete anything when the invoking channel is absent from Yapper inventory", async () => {
  let deleteCalls = 0;
  const api = {
    async getRoles() { return roles; },
    async getChannels() { return { categories: [], channels: [{ id: uuid(601), name: "some-other-channel" }] }; },
    async getMember() { return { roles: [uuid(99)] }; },
    async deleteChannel() { deleteCalls += 1; },
  };
  const store = {
    async getResources() { return { map: {} }; },
    async saveBackup() { return uuid(888); },
    async pruneBackups() {},
  };
  const bot = new YapperCommunityBot({ serverId }, { api, store, logger: { info() {}, warn() {}, error() {} } });
  bot.botUserId = uuid(77);

  await assert.rejects(
    bot.setup(uuid(78), { preserveChannelId: uuid(600) }),
    /channel.*not found.*No channels were deleted/i,
  );
  assert.equal(deleteCalls, 0);
});

test("snoozer-setup passes the command channel as the only channel to preserve", async () => {
  const ownerId = "449268b6-0d22-4e26-81ff-fd54e2b02418";
  const commandChannelId = uuid(650);
  let setupOptions = null;
  let response = "";
  const bot = new YapperCommunityBot({ serverId, ownerId }, {
    api: { async send(_channel, content) { response = content; } },
    store: {},
    logger: { info() {}, warn() {}, error() {} },
  });
  bot.setup = async (_actorId, options) => {
    setupOptions = options;
    return {
      backupId: uuid(888), categoryCount: 8, channelCount: 42,
      roleCount: 18, deletedChannelCount: 12,
      panelResult: { total: 12, posted: 12, updated: 0, skipped: 0, errors: [] },
    };
  };

  await bot.onMessage({
    server_id: serverId,
    channel_id: commandChannelId,
    author_id: ownerId,
    content: "/snoozer-setup",
  });

  assert.deepEqual(setupOptions, { preserveChannelId: commandChannelId });
  assert.match(response, /Other channels deleted: 12/);
  assert.ok(response.includes(commandChannelId));
});

test("snoozer-rebuild remains non-destructive", async () => {
  const ownerId = "449268b6-0d22-4e26-81ff-fd54e2b02418";
  const commandChannelId = uuid(651);
  let setupOptions = "not-called";
  const bot = new YapperCommunityBot({ serverId, ownerId }, {
    api: { async send() {} },
    store: {},
    logger: { info() {}, warn() {}, error() {} },
  });
  bot.setup = async (_actorId, options) => {
    setupOptions = options;
    return { backupId: uuid(888), categoryCount: 8, channelCount: 42, roleCount: 18, deletedChannelCount: 0 };
  };
  await bot.onMessage({
    server_id: serverId,
    channel_id: commandChannelId,
    author_id: ownerId,
    content: "/snoozer-rebuild",
  });
  assert.equal(setupOptions, undefined);
});


test("setup validates every channel ID before deleting any channels", async () => {
  let deleteCalls = 0;
  const api = {
    async getRoles() { return roles; },
    async getChannels() {
      return { categories: [], channels: [
        { id: uuid(600), name: "setup-command-room" },
        { id: "not-a-uuid", name: "broken-channel-record" },
      ] };
    },
    async getMember() { return { roles: [uuid(99)] }; },
    async deleteChannel() { deleteCalls += 1; },
  };
  const store = {
    async getResources() { return { map: {} }; },
    async saveBackup() { return uuid(888); },
    async pruneBackups() {},
  };
  const bot = new YapperCommunityBot({ serverId }, { api, store, logger: { info() {}, warn() {}, error() {} } });
  bot.botUserId = uuid(77);

  await assert.rejects(
    bot.setup(uuid(78), { preserveChannelId: uuid(600) }),
    /without a valid ID\. No channels were deleted/,
  );
  assert.equal(deleteCalls, 0);
});


test("Yapper publishes all 12 permanent community panels and refreshes them without duplicates", async () => {
  const panelKeys = [
    "getting_started", "member_hub", "rules", "faq", "service_status", "ticket_panel",
    "bot_control", "events", "giveaways", "suggestions", "bug_reports", "polls_votes",
  ];
  const messagesByChannel = new Map();
  const posted = [];
  const updated = [];
  const botUserId = uuid(77);
  const api = {
    async request(path) {
      const channelId = path.split("/")[2];
      return { messages: [...(messagesByChannel.get(channelId) ?? [])] };
    },
    async send(channelId, content, options) {
      assert.equal(content, "");
      assert.equal(options.embeds.length, 1);
      assert.ok(Array.isArray(options.components));
      assert.ok(options.components.length > 0);
      const message = {
        id: uuid(800 + posted.length),
        author_id: botUserId,
        embeds: options.embeds,
        components: options.components,
      };
      messagesByChannel.set(channelId, [...(messagesByChannel.get(channelId) ?? []), message]);
      posted.push({ channelId, message });
      return message;
    },
    async editMessage(channelId, messageId, body) {
      const messages = messagesByChannel.get(channelId) ?? [];
      const message = messages.find(item => item.id === messageId);
      assert.ok(message, "existing panel message should be found for in-place update");
      Object.assign(message, body);
      updated.push({ channelId, messageId, body });
      return message;
    },
  };
  const bot = new YapperCommunityBot({ serverId }, {
    api,
    store: {},
    logger: { info() {}, warn() {}, error() {} },
  });
  bot.botUserId = botUserId;
  bot.resources = Object.fromEntries(panelKeys.map((key, index) => [key, uuid(700 + index)]));

  const first = await bot.publishPermanentPanels();
  assert.equal(first.total, 12);
  assert.equal(first.posted, 12);
  assert.equal(first.updated, 0);
  assert.equal(first.skipped, 0);
  assert.deepEqual(first.errors, []);
  assert.equal(posted.length, 12);
  assert.equal(new Set(posted.map(item => item.channelId)).size, 12);
  for (const { message } of posted) {
    assert.match(message.embeds[0].footer.text, /SNOOZER_YAPPER_PANEL:.*:v1/);
    assert.ok(message.components.some(row => row.components.length > 0));
  }

  const second = await bot.publishPermanentPanels();
  assert.equal(second.total, 12);
  assert.equal(second.posted, 0);
  assert.equal(second.updated, 12);
  assert.equal(second.skipped, 0);
  assert.deepEqual(second.errors, []);
  assert.equal(posted.length, 12, "refresh must not create duplicate panel posts");
  assert.equal(updated.length, 12, "refresh must update each existing panel in place");
});

test("/snoozer-panels publishes the panels without invoking destructive setup", async () => {
  const ownerId = "449268b6-0d22-4e26-81ff-fd54e2b02418";
  const channelId = uuid(710);
  let response = "";
  let publishCalls = 0;
  let setupCalls = 0;
  const bot = new YapperCommunityBot({ serverId, ownerId }, {
    api: { async send(_channel, content) { response = content; } },
    store: {},
    logger: { info() {}, warn() {}, error() {} },
  });
  bot.publishPermanentPanels = async () => {
    publishCalls += 1;
    return { total: 12, posted: 9, updated: 3, skipped: 0, errors: [] };
  };
  bot.setup = async () => {
    setupCalls += 1;
    throw new Error("Destructive setup must not run for a panel refresh.");
  };

  await bot.onMessage({
    server_id: serverId,
    channel_id: channelId,
    author_id: ownerId,
    content: "/snoozer-panels",
  });

  assert.equal(publishCalls, 1);
  assert.equal(setupCalls, 0);
  assert.match(response, /Published: 9/);
  assert.match(response, /Updated: 3/);
  assert.match(response, /Total ready: 12\/12/);
});

test("Yapper Member Hub notification buttons toggle the selected role", async () => {
  const userId = uuid(720);
  const roleId = uuid(721);
  const callbacks = [];
  const added = [];
  const removed = [];
  const bot = new YapperCommunityBot({ serverId }, {
    api: {
      async callback(_event, body) { callbacks.push(body); },
      async getMember() { return { roles: [] }; },
      async addRole(_server, user, role) { added.push([user, role]); },
      async removeRole(_server, user, role) { removed.push([user, role]); },
    },
    store: {},
    logger: { info() {}, warn() {}, error() {} },
  });
  bot.roleIds = { notify_updates: roleId };

  await bot.onInteraction({
    id: uuid(722), token: "interaction-token",
    custom_id: "member:role:updates", user_id: userId,
  });

  assert.deepEqual(added, [[userId, roleId]]);
  assert.deepEqual(removed, []);
  assert.equal(callbacks[0].type, "ack");
  assert.match(callbacks[1].content, /updates notifications enabled/);
});


test("shared Yapper announcements suppress unsolicited member and role mentions", async () => {
  const deliveryId = uuid(910);
  const announcementId = uuid(911);
  const messageId = uuid(912);
  const channelId = uuid(913);
  const sent = [];
  const finished = [];
  const api = {
    async request(path) {
      assert.equal(path, "/channels/" + channelId + "/messages?limit=100");
      return [];
    },
    async send(target, content) {
      sent.push({ target, content });
      return { id: messageId };
    },
  };
  const store = {
    async claimCommunityAnnouncementDeliveries(provider, limit) {
      assert.equal(provider, "yapper");
      assert.equal(limit, 5);
      return [{
        id: deliveryId,
        announcement_id: announcementId,
        source_event_key: "manual:mention-safety-test",
        category: "updates",
        title: "@everyone Snoozer update",
        body: "Do not ping @here or <@123456789012345678>.",
      }];
    },
    async finishCommunityAnnouncementDelivery(...args) { finished.push(args); return true; },
  };
  const bot = new YapperCommunityBot({
    serverId,
    communityAnnouncementsEnabled: true,
  }, { api, store, logger: { info() {}, warn() {}, error() {} } });
  bot.resources.announcements = channelId;

  const delivered = await bot.flushCommunityAnnouncements();

  assert.equal(delivered, 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].target, channelId);
  assert.ok(sent[0].content.includes("@\u200beveryone"));
  assert.ok(sent[0].content.includes("@\u200bhere"));
  assert.ok(sent[0].content.includes("<@\u200b123456789012345678>"));
  assert.equal(sent[0].content.includes("@everyone"), false);
  assert.equal(sent[0].content.includes("@here"), false);
  assert.deepEqual(finished, [[deliveryId, true, messageId]]);
});
