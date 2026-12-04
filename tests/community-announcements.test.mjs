import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { DiscordCommunityPanels } from "../workers/discord-presence/community-panels.mjs";
import { YapperCommunityBot } from "../workers/yapper-bot/community-bot.mjs";

const read = path => readFile(new URL("../" + path, import.meta.url), "utf8");
const uuid = n => "30000000-0000-4000-8000-" + String(n).padStart(12, "0");
const snowflake = n => "123456789012345" + String(n).padStart(2, "0");

test("central notification migration isolates tables and requires Owner AAL2", async () => {
  const sql = await read("supabase/migrations/20261202135726_cross_platform_community_notifications.sql");
  for (const table of [
    "community_announcements",
    "community_announcement_deliveries",
    "community_announcement_reads",
    "community_notification_preferences",
    "community_notification_sync",
  ]) {
    assert.match(sql, new RegExp("create table snoozer\\." + table));
    assert.match(sql, new RegExp("alter table snoozer\\." + table + " enable row level security"));
  }
  assert.match(sql, /coalesce\(auth\.jwt\(\)->>'aal',''\)\s*<>\s*'aal2'/i);
  assert.match(sql, /public\.is_platform_owner\(\)/);
  assert.match(sql, /community_announcement_delivery_claim/);
  assert.match(sql, /community_announcement_delivery_register_external/);
  assert.match(sql, /community_notification_preference_baseline_targets/);
});

test("maintenance setting is treated as boolean and old independent triggers are replaced", async () => {
  const sql = await read("supabase/migrations/20261202135726_cross_platform_community_notifications.sql");
  assert.match(sql, /v_enabled := new\.value;/);
  assert.doesNotMatch(sql, /new\.value\s*=\s*'true'::jsonb/);
  assert.match(sql, /drop trigger if exists discord_maintenance_announcement/);
  assert.match(sql, /drop trigger if exists yapper_maintenance_announcement/);
  assert.match(sql, /create trigger community_maintenance_announcement/);
});

test("incident status updates publish from the public update record, avoiding a duplicate incident edit notice", async () => {
  const sql = await read("supabase/migrations/20261202135726_cross_platform_community_notifications.sql");
  assert.match(sql, /create trigger community_status_incident_announcement\s+after insert or update on public\.status_incidents/s);
  assert.match(sql, /create trigger community_status_update_announcement\s+after insert on public\.status_incident_updates/s);
  assert.match(sql, /new\.visibility<>'public'/);
  assert.match(sql, /coalesce\(old\.public_visible,false\) or not new\.public_visible/);
  assert.match(sql, /status-update:'\|\|new\.id::text/);
});

test("Discord shared delivery uses stable markers and restricts role pings to mentionable roles", async () => {
  const posted = [];
  const pinned = [];
  const permissionPatches = [];
  const finished = [];
  const errors = [];
  const announcementId = uuid(1);
  const roleId = snowflake(1);
  const channelId = snowflake(2);
  const messageId = snowflake(3);
  const panels = new DiscordCommunityPanels({
    guildId: snowflake(4), botUserId: snowflake(5), applicationId: snowflake(6),
    communityAnnouncementsEnabled: true,
  }, {
    api: {
      async request(path, options = {}) {
        if (path.endsWith("/messages?limit=100")) return [];
        if (options.method === "PATCH") { permissionPatches.push({ path, body: options.body }); return {}; }
        if (path === "/channels/" + channelId) return { permission_overwrites: [] };
        if (path.includes("/roles")) return [{ id: roleId, mentionable: true }];
        if (options.method === "POST") {
          posted.push({ path, body: options.body });
          return { id: messageId };
        }
        if (options.method === "PUT") { pinned.push(path); return null; }
        throw new Error("Unexpected Discord request " + path);
      },
    },
    store: {
      async claimCommunityAnnouncementDeliveries() {
        return [{ id: uuid(2), announcement_id: announcementId, category: "updates", title: "New release", body: "New release details", priority: "important" }];
      },
      async finishCommunityAnnouncementDelivery(...args) { finished.push(args); return true; },
    },
    logger: { info() {}, warn() {}, error(...args) { errors.push(args); } },
  });
  panels.resources = { announcements: channelId };
  panels.roleIds = { notify_updates: roleId };
  const delivered = await panels.flushCommunityAnnouncements();
  assert.equal(delivered, 1, JSON.stringify(errors));
  assert.equal(posted.length, 1);
  assert.equal(posted[0].path, "/channels/" + channelId + "/messages");
  assert.deepEqual(posted[0].body.allowed_mentions, { parse: [], roles: [roleId] });
  assert.match(posted[0].body.embeds[0].footer.text, new RegExp(announcementId));
  assert.deepEqual(pinned, ["/channels/" + channelId + "/pins/" + messageId]);
  assert.equal(permissionPatches.length, 1);
  assert.equal(permissionPatches[0].path, "/channels/" + channelId);
  assert.equal(permissionPatches[0].body.permission_overwrites[0].id, snowflake(5));
  assert.equal(permissionPatches[0].body.permission_overwrites[0].allow, String(1 << 13));
  assert.equal(finished[0][1], true);
  assert.equal(finished[0][2], messageId);
});

test("Discord does not ping a notification role which is not configured as mentionable", async () => {
  const posted = [];
  const roleId = snowflake(11);
  const panels = new DiscordCommunityPanels({
    guildId: snowflake(12), botUserId: snowflake(13), applicationId: snowflake(14),
    communityAnnouncementsEnabled: true,
  }, {
    api: {
      async request(path, options = {}) {
        if (path.endsWith("/messages?limit=100")) return [];
        if (path.includes("/roles")) return [{ id: roleId, mentionable: false }];
        if (options.method === "POST") { posted.push(options.body); return { id: snowflake(15) }; }
        throw new Error("Unexpected Discord request " + path);
      },
    },
    store: {
      async claimCommunityAnnouncementDeliveries() {
        return [{ id: uuid(3), announcement_id: uuid(4), category: "events", title: "Event", body: "Details", priority: "normal" }];
      },
      async finishCommunityAnnouncementDelivery() { return true; },
    },
    logger: { info() {}, warn() {}, error() {} },
  });
  panels.resources = { events: snowflake(16) };
  panels.roleIds = { notify_events: roleId };
  await panels.flushCommunityAnnouncements();
  assert.equal(posted[0].content, "");
  assert.deepEqual(posted[0].allowed_mentions, { parse: [], roles: [] });
});

test("Discord can reconcile an existing provider message without posting a duplicate", async () => {
  const announcementId = uuid(5);
  const existingId = snowflake(17);
  const posted = [];
  const finished = [];
  const panels = new DiscordCommunityPanels({
    guildId: snowflake(18), botUserId: snowflake(19), applicationId: snowflake(20),
    communityAnnouncementsEnabled: true,
  }, {
    api: {
      async request(path, options = {}) {
        if (path.endsWith("/messages?limit=100")) return [{ id: existingId, embeds: [{ footer: { text: "SNOOZER_ANNOUNCEMENT:" + announcementId } }] }];
        if (options.method === "POST") { posted.push(options.body); return { id: snowflake(21) }; }
        throw new Error("Unexpected Discord request " + path);
      },
    },
    store: {
      async claimCommunityAnnouncementDeliveries() {
        return [{ id: uuid(6), announcement_id: announcementId, category: "giveaways", title: "Giveaway", body: "Prize", priority: "normal" }];
      },
      async finishCommunityAnnouncementDelivery(...args) { finished.push(args); return true; },
    },
    logger: { info() {}, warn() {}, error() {} },
  });
  panels.resources = { giveaways: snowflake(22) };
  assert.equal(await panels.flushCommunityAnnouncements(), 1);
  assert.equal(posted.length, 0);
  assert.equal(finished[0][2], existingId);
});

test("Yapper uses the shared delivery record and a stable message marker", async () => {
  const announcementId = uuid(7);
  const messageId = uuid(8);
  const sent = [];
  const pinned = [];
  const finished = [];
  const bot = new YapperCommunityBot({ serverId: uuid(9), communityAnnouncementsEnabled: true }, {
    api: {
      async request(path) {
        if (path.endsWith("/messages?limit=100")) return [];
        throw new Error("Unexpected Yapper request " + path);
      },
      async send(channelId, content) { sent.push({ channelId, content }); return { id: messageId }; },
      async pinMessage(channelId, id) { pinned.push({ channelId, messageId: id }); },
    },
    store: {
      async claimCommunityAnnouncementDeliveries() {
        return [{ id: uuid(10), announcement_id: announcementId, category: "events", title: "Community event", body: "Details", priority: "important" }];
      },
      async finishCommunityAnnouncementDelivery(...args) { finished.push(args); return true; },
    },
    logger: { info() {}, warn() {}, error() {} },
  });
  bot.resources = { events: uuid(11) };
  assert.equal(await bot.flushCommunityAnnouncements(), 1);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].channelId, uuid(11));
  assert.match(sent[0].content, new RegExp("SNOOZER_ANNOUNCEMENT:" + announcementId));
  assert.deepEqual(pinned, [{ channelId: uuid(11), messageId }]);
  assert.equal(finished[0][1], true);
  assert.equal(finished[0][2], messageId);
});

test("Discord sends an explicit owner @everyone ping and pins an important announcement", async () => {
  const posted = [];
  const pinned = [];
  const permissionPatches = [];
  const finished = [];
  const errors = [];
  const channelId = snowflake(30);
  const messageId = snowflake(31);
  const announcementId = uuid(30);
  const panels = new DiscordCommunityPanels({
    guildId: snowflake(32), botUserId: snowflake(33), applicationId: snowflake(34),
    communityAnnouncementsEnabled: true,
  }, {
    api: {
      async request(path, options = {}) {
        if (path.endsWith("/messages?limit=100")) return [];
        if (options.method === "PATCH") { permissionPatches.push({ path, body: options.body }); return {}; }
        if (path === "/channels/" + channelId) return { permission_overwrites: [] };
        if (options.method === "POST") { posted.push(options.body); return { id: messageId }; }
        if (options.method === "PUT") { pinned.push(path); return null; }
        throw new Error("Unexpected Discord request " + path);
      },
    },
    store: {
      async claimCommunityAnnouncementDeliveries() {
        return [{
          id: uuid(35), announcement_id: announcementId, category: "updates",
          title: "Christmas is coming to Snoozer",
          body: "Christmas arrives tomorrow. @everyone please take a look.",
          priority: "important", source: "owner",
        }];
      },
      async finishCommunityAnnouncementDelivery(...args) { finished.push(args); return true; },
    },
    logger: { info() {}, warn() {}, error(...args) { errors.push(args); } },
  });
  panels.resources = { announcements: channelId };
  const delivered = await panels.flushCommunityAnnouncements();
  assert.equal(delivered, 1, JSON.stringify(errors));
  assert.equal(posted.length, 1);
  assert.equal(posted[0].content, "@everyone");
  assert.deepEqual(posted[0].allowed_mentions, { parse: ["everyone"], roles: [] });
  assert.doesNotMatch(posted[0].embeds[0].description, /@everyone/i);
  assert.deepEqual(pinned, ["/channels/" + channelId + "/pins/" + messageId]);
  assert.equal(permissionPatches.length, 1);
  assert.equal(permissionPatches[0].path, "/channels/" + channelId);
  assert.equal(permissionPatches[0].body.permission_overwrites[0].id, snowflake(33));
  assert.equal(permissionPatches[0].body.permission_overwrites[0].allow, String((1 << 13) + (1 << 17)));
  assert.equal(finished[0][1], true);
});
