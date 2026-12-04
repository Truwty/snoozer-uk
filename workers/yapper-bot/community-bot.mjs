import {
  YAPPER_SERVER_LAYOUT, YAPPER_ROLE_LAYOUT, YAPPER_BOT_ROLE_NAME, YAPPER_STAFF_ROLE_KEYS,
  mapYapperRoles, channelPrivacy,
} from "./layout.mjs";
import { HELP_CENTRE_URL } from "../community-links.mjs";

export const YAPPER_COMMANDS = [
  ["snoozer-setup", "Back up the server, delete every channel except this command channel, then rebuild Snoozer."],
  ["snoozer-panels", "Publish or refresh the permanent Snoozer panels across Yapper channels (Admin)."],
  ["snoozer-backup", "Save a backup of the current Yapper server layout."],
  ["snoozer-rebuild", "Reconcile Snoozer channels while preserving unrelated channels."],
  ["snoozer-restore", "Restore the last saved Snoozer server configuration."],
  ["snoozer-help", "Show Snoozer community bot commands."],
  ["snoozer-ticket", "Open a private support ticket by DM."],
  ["snoozer-ticket-queue", "Show the open support ticket queue (staff only)."],
  ["snoozer-ticket-reply", "Reply to a support ticket: ticket UUID | message (staff only)."],
  ["snoozer-ticket-close", "Close a support ticket by UUID (staff only)."],
  ["snoozer-suggest", "Submit a Snoozer suggestion: title | details."],
  ["snoozer-bug", "Submit a Snoozer bug report: title | details."],
  ["snoozer-poll", "Create a community poll: title | question (staff only)."],
  ["snoozer-event", "Publish a community event: title | ISO date and time | details (Event Host or staff)."],
  ["snoozer-warn", "Warn a member: UUID | reason (moderators only)."],
  ["snoozer-timeout", "Timeout a member: UUID | minutes | reason (moderators only)."],
  ["snoozer-kick", "Kick a member: UUID | reason (moderators only)."],
  ["snoozer-ban", "Ban a member: UUID | reason (senior moderators only)."],
  ["snoozer-unban", "Unban a member by UUID (senior moderators only)."],
  ["snoozer-case-history", "Review moderation history for a member (staff only)."],
  ["snoozer-appeal", "Appeal a moderation case: case UUID | reason."],
  ["snoozer-appeals", "Show pending moderation appeals (staff only)."],
  ["snoozer-appeal-review", "Review an appeal: appeal UUID | accepted or rejected | response (staff only)."],
  ["snoozer-role", "Toggle optional updates, events or giveaway notifications."],
  ["snoozer-announce", "Create a shared website, Discord and Yapper announcement (staff only)."],
  ["snoozer-changelog", "Publish an official Snoozer changelog entry (staff only)."],
  ["snoozer-roadmap", "Publish the current public Snoozer roadmap."],
  ["snoozer-status", "Publish the Snoozer status page link."],
].map(([name, description]) => ({ name, description }));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const clean = (value, max = 1800) => String(value ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, max);
const cleanCommunityText = (value, max = 1800) => clean(value, max).replace(/@/g, "@\u200b");
const extractYapperMessageId = value => {
  const candidates = [value?.id, value?.message_id, value?.messageId, value?.message?.id, value?.data?.id, value?.data?.message_id, value?.data?.message?.id, value?.result?.id, value?.result?.message?.id];
  return candidates.find(id => UUID.test(String(id ?? ""))) ?? null;
};
const extractYapperMessages = value => {
  const candidates = [value, value?.messages, value?.data, value?.data?.messages, value?.result, value?.result?.messages];
  return candidates.find(Array.isArray) ?? [];
};
const parseId = value => String(value ?? "").match(/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i)?.[0] ?? null;
const PERMANENT_PANEL_CHANNEL_KEYS = [
  "getting_started", "member_hub", "rules", "faq", "service_status", "ticket_panel",
  "bot_control", "events", "giveaways", "suggestions", "bug_reports", "polls_votes",
];

function unwrapYapperMember(value) {
  let current = value;
  for (let depth = 0; depth < 5; depth += 1) {
    if (!current || typeof current !== "object" || Array.isArray(current)) break;
    const nested = current.member ?? current.data?.member ?? current.data ?? current.result;
    if (!nested || typeof nested !== "object" || nested === current) break;
    current = nested;
  }
  return current;
}

export function extractYapperMemberRoleIds(response) {
  const member = unwrapYapperMember(response);
  let roles = member?.roles ?? member?.role_ids ?? member?.roleIds ?? [];
  if (!Array.isArray(roles) && roles && typeof roles === "object") roles = Object.values(roles);
  if (!Array.isArray(roles)) return new Set();
  return new Set(roles.map(role => {
    if (typeof role === "string") return role.trim().toLowerCase();
    if (!role || typeof role !== "object") return "";
    return String(role.id ?? role.role_id ?? role.roleId ?? "").trim().toLowerCase();
  }).filter(Boolean));
}
const split = value => String(value ?? "").split("|").map(item => item.trim());
const HELP = [
  "**Snoozer Community Bot**",
  "/snoozer-ticket category | subject | details — private DM support ticket.",
  "/snoozer-suggest title | details and /snoozer-bug title | details — submit ideas and bugs.",
  "/snoozer-role updates|events|giveaways — toggle notification roles.",
  "/snoozer-announce category | title | details | optional ISO-8601 time — publish across all selected community destinations.",
  "/snoozer-roadmap and /snoozer-status — official Snoozer links.",
  "/snoozer-panels — publish or refresh the permanent channel panels (Admin).",
  "Staff: /snoozer-setup, /snoozer-backup, /snoozer-rebuild, /snoozer-restore, /snoozer-ticket-queue, /snoozer-ticket-reply, /snoozer-ticket-close, /snoozer-warn, /snoozer-timeout, /snoozer-kick, /snoozer-ban, /snoozer-appeals, /snoozer-appeal-review, /snoozer-changelog, /snoozer-event.",
  "Support tickets use private DMs rather than Discord-style member-specific channels.",
].join("\n");

export class YapperCommunityBot {
  constructor(config, dependencies = {}) {
    this.serverId = config.serverId;
    this.ownerId = typeof config.ownerId === "string" ? config.ownerId.trim().toLowerCase() : "";
    this.api = dependencies.api;
    this.store = dependencies.store;
    this.fetcher = dependencies.fetcher ?? globalThis.fetch;
    this.logger = dependencies.logger ?? console;
    this.roleIds = {};
    this.resources = {};
    this.botUserId = null;
    this.memberCache = new Map();
    this.config = config;
    this.communityAnnouncementsEnabled = config.communityAnnouncementsEnabled === true;
    this.lastCommunityPreferenceBaselineAt = 0;
  }

  async start() {
    const me = await this.api.getMe();
    this.botUserId = me?.id;
    if (!UUID.test(this.botUserId ?? "")) throw new Error("Yapper /me did not return the bot account UUID.");
    // Commands are bot-wide, so publish them as soon as the token is validated.
    // This avoids leaving a stale command list if a later server check fails.
    await this.api.setCommands(YAPPER_COMMANDS);
    this.logger.info("[yapper-bot] registered " + YAPPER_COMMANDS.length + " commands.");

    // A successful GET /servers/:id is the API's membership/access check.
    // Do not require a top-level response.id: Yapper may return server details
    // inside an envelope, and the requested server ID is already in the URL.
    await this.api.getServer(this.serverId);
    const liveRoles = await this.api.getRoles(this.serverId);
    this.roleIds = mapYapperRoles(liveRoles).roleIds;
    const state = await this.store.getState(this.serverId);
    this.resources = (await this.store.getResources(this.serverId)).map;
    this.roleIds = { ...Object.fromEntries(Object.entries(this.resources).filter(([key]) => key.startsWith("role_")).map(([key, id]) => [key.slice(5), id])), ...this.roleIds };
    const savedConfig = state?.config && typeof state.config === "object" ? state.config : {};
    this.eventCursor = String(state?.event_cursor ?? "0");
    this.stateConfig = savedConfig;
    await this.store.setState(this.serverId, this.botUserId, this.eventCursor, savedConfig);
    const registeredPanels = PERMANENT_PANEL_CHANNEL_KEYS.filter(key => UUID.test(this.channel(key) ?? "")).length;
    if (registeredPanels > 0) {
      // Panel refresh touches 12 Yapper channels and can be slow while the
      // provider is rate-limiting or recovering. Do not block the bot's
      // online handshake or event polling on cosmetic/startup panel work.
      this.logger.info("[yapper-bot] startup panel refresh queued in the background (" + registeredPanels + " mapped panel channels).");
      this.startupPanelRefresh = this.publishPermanentPanels()
        .then(panels => {
          const ready = panels.posted + panels.updated;
          this.logger.info("[yapper-bot] startup panel refresh completed (" + ready + "/" + panels.total + " ready; " + panels.posted + " published; " + panels.updated + " updated).");
          if (panels.errors.length) this.logger.warn("[yapper-bot] startup panel refresh errors:", panels.errors);
        })
        .catch(error => {
          this.logger.error("[yapper-bot] startup panel refresh failed:", error?.message ?? error);
        });
    }
    await this.publishReleaseIfChanged();
    this.logger.info("[yapper-bot] online as " + clean(me.username ?? me.display_name, 80) + ".");
    await this.reportHealth("online", "Yapper bot connected and event polling is ready.");
    await this.publishRoadmap().catch(error => this.logger.warn("[yapper-bot] initial roadmap publish failed: " + clean(error?.message ?? error, 300)));
    return { me, state, savedConfig: this.stateConfig };
  }

  channel(key) { return this.resources[key] ?? null; }
  async post(key, content, options = {}) {
    const id = this.channel(key);
    if (!id) { this.logger.warn("[yapper-bot] channel is not registered: " + key); return null; }
    return this.api.send(id, content, options);
  }

  async member(userId) {
    const cached = this.memberCache.get(userId);
    if (cached && cached.until > Date.now()) return cached.value;
    const value = await this.api.getMember(this.serverId, userId);
    this.memberCache.set(userId, { value, until: Date.now() + 10_000 });
    return value;
  }
  async hasRole(userId, keys) {
    const member = await this.member(userId);
    const ids = extractYapperMemberRoleIds(member);
    return keys.some(key => this.roleIds[key] && ids.has(String(this.roleIds[key]).toLowerCase()));
  }
  async syncProfileRoleAchievements() {
    if (!this.store?.communityRoleAchievementTargets || !this.store?.communityRoleAchievementSync) return 0;
    const targets = await this.store.communityRoleAchievementTargets("yapper");
    let synced = 0;
    for (const target of Array.isArray(targets) ? targets : []) {
      const externalUserId = target?.external_user_id;
      if (!UUID.test(externalUserId ?? "")) continue;
      let roleIds = [];
      try {
        const member = await this.api.getMember(this.serverId, externalUserId);
        roleIds = [...extractYapperMemberRoleIds(member)];
      } catch (error) {
        if (error?.status !== 404 && !/HTTP 404/.test(String(error?.message ?? ""))) {
          this.logger.warn("[yapper-bot] linked member role recognition sync deferred:", error?.message ?? error);
          continue;
        }
      }
      await this.store.communityRoleAchievementSync("yapper", externalUserId, roleIds);
      synced += 1;
    }
    return synced;
  }
  isOwner(userId) {
    return UUID.test(userId ?? "") && Boolean(this.ownerId) && String(userId).toLowerCase() === this.ownerId;
  }
  async requireStaff(event) {
    const id = event?.author_id ?? event?.user_id;
    if (!UUID.test(id ?? "") || (!this.isOwner(id) && !await this.hasRole(id, YAPPER_STAFF_ROLE_KEYS))) {
      throw new Error("This command is restricted to Snoozer staff.");
    }
    return id;
  }
  async requireAdmin(event) {
    const id = event?.author_id ?? event?.user_id;
    if (!UUID.test(id ?? "") || (!this.isOwner(id) && !await this.hasRole(id, ["admin"]))) {
      throw new Error("Only Snoozer Admins can run this command.");
    }
    return id;
  }
  async requireModerator(event, senior = false) {
    const id = await this.requireStaff(event);
    if (!await this.hasRole(id, senior ? ["admin", "senior_moderator"] : ["admin", "senior_moderator", "moderator"])) {
      throw new Error("You do not have the required moderation role.");
    }
    return id;
  }

  async snapshot(actorId) {
    const [roles, inventory] = await Promise.all([this.api.getRoles(this.serverId), this.api.getChannels(this.serverId)]);
    return {
      schema: 1, server_id: this.serverId, created_at: new Date().toISOString(), created_by: actorId,
      roles: roles.map(role => ({ id: role.id, name: role.name })),
      categories: inventory.categories.map(item => ({ id: item.id, name: item.name, position: item.position ?? null })),
      channels: inventory.channels.map(item => ({
        id: item.id, name: item.name, type: item.type, category_id: item.category_id ?? item.category?.id ?? null,
        category_name: item.category?.name ?? null, position: item.position ?? null, private: Boolean(item.private),
        read_only: Boolean(item.read_only), slowmode: Number(item.slowmode ?? 0),
      })),
    };
  }
  async createBackup(actorId) {
    const snapshot = await this.snapshot(actorId);
    const id = await this.store.saveBackup(this.serverId, actorId, snapshot);
    if (!UUID.test(id ?? "")) throw new Error("The server backup could not be saved to Supabase.");
    await this.store.pruneBackups(this.serverId, 30);
    return { id, categories: snapshot.categories.length, channels: snapshot.channels.length, roles: snapshot.roles.length };
  }

  async setup(actorId, options = {}) {
    const preserveChannelId = String(options.preserveChannelId ?? "").trim().toLowerCase();
    if (preserveChannelId && !UUID.test(preserveChannelId)) {
      throw new Error("Run /snoozer-setup inside a server channel so that channel can be preserved.");
    }
    // Capture the complete pre-reset structure before any channel is removed.
    const backup = await this.createBackup(actorId);
    const [roles, initialInventory, botMember] = await Promise.all([
      this.api.getRoles(this.serverId), this.api.getChannels(this.serverId), this.api.getMember(this.serverId, this.botUserId),
    ]);
    let inventory = initialInventory;
    const mapped = mapYapperRoles(roles);
    if (mapped.missing.length) {
      throw new Error("Create these roles in Yapper first, then rerun /snoozer-setup:\n" + mapped.missing.map(name => "• " + name).join("\n"));
    }
    const botRoles = extractYapperMemberRoleIds(botMember);
    const botRoleId = String(mapped.roleIds.bot ?? "").toLowerCase();
    if (!botRoles.has(botRoleId)) {
      const memberShape = unwrapYapperMember(botMember);
      const fields = memberShape && typeof memberShape === "object" ? Object.keys(memberShape).slice(0, 12).join(",") : "unrecognised";
      this.logger.warn("[yapper-bot] setup role preflight did not match Snoozer Bot (member_fields=" + fields + ", role_count=" + botRoles.size + ").");
      throw new Error("Yapper member lookup did not return the Snoozer Bot role on the bot account. The member response contained " + botRoles.size + " role IDs; this is separate from the role permission settings.");
    }
    let deletedChannelCount = 0;
    if (preserveChannelId) {
      if (!Array.isArray(inventory?.channels)) {
        throw new Error("Yapper did not return a usable channel inventory. No channels were deleted.");
      }
      const listedChannels = inventory.channels;
      const invalidChannel = listedChannels.find(item => !UUID.test(item?.id ?? ""));
      if (invalidChannel) {
        throw new Error("Yapper returned a channel without a valid ID. No channels were deleted.");
      }
      const channelIds = listedChannels.map(item => String(item.id).toLowerCase());
      if (new Set(channelIds).size !== channelIds.length) {
        throw new Error("Yapper returned duplicate channel IDs. No channels were deleted.");
      }
      const preservedChannel = listedChannels.find(item => String(item.id).trim().toLowerCase() === preserveChannelId);
      if (!preservedChannel) {
        throw new Error("The channel used to run /snoozer-setup was not found in the server channel list. No channels were deleted.");
      }

      const channelsToDelete = listedChannels.filter(item => String(item.id).trim().toLowerCase() !== preserveChannelId);
      for (const channel of channelsToDelete) {
        try {
          await this.api.deleteChannel(channel.id);
          deletedChannelCount += 1;
        } catch (error) {
          const providerPausedDestructiveActions = error?.status === 400
            && /paused from deleting, kicking, banning and timing people out/i.test(String(error?.message ?? ""));
          if (providerPausedDestructiveActions) {
            throw new Error(
              "Yapper has temporarily paused destructive actions on this server. The reset stopped after "
              + deletedChannelCount + " channel(s) were deleted. No further channels were deleted and Snoozer layout rebuilding did not start. "
              + "Wait for Yapper to lift the pause, then rerun /snoozer-setup. You can use /snoozer-rebuild in the meantime "
              + "to add or repair Snoozer channels without deleting the remaining channels. Yapper says the server owner has been notified.",
            );
          }
          throw error;
        }
      }

      inventory = await this.api.getChannels(this.serverId);
      const stillPresent = (inventory.channels ?? []).some(item => String(item?.id ?? "").trim().toLowerCase() === preserveChannelId);
      if (!stillPresent) {
        throw new Error("Yapper no longer lists the command channel after the reset. Stopped before rebuilding the layout.");
      }
      this.logger.info("[yapper-bot] setup reset removed " + deletedChannelCount + " other channels and preserved the command channel.");
    }

    const oldResources = (await this.store.getResources(this.serverId)).map;
    const created = [];
    const categories = new Map((inventory.categories ?? []).map(item => [String(item.name).toLowerCase(), item]));
    const channels = new Map(inventory.channels.map(item => [String(item.name).toLowerCase(), item]));
    const channelById = new Map(inventory.channels.map(item => [String(item.id), item]));
    const registered = [
      { resource_key: "guild", resource_type: "category", external_id: this.serverId, name: "Snoozer Yapper Server" },
      ...YAPPER_ROLE_LAYOUT.map(item => ({ resource_key: "role_" + item.key, resource_type: "role", external_id: mapped.roleIds[item.key], name: item.name })),
      { resource_key: "role_bot", resource_type: "role", external_id: mapped.roleIds.bot, name: YAPPER_BOT_ROLE_NAME },
    ];

    for (const category of YAPPER_SERVER_LAYOUT) {
      let parent = categories.get(category.name.toLowerCase());
      if (!parent) {
        parent = await this.api.createCategory(this.serverId, category.name);
        if (!UUID.test(parent?.id ?? "")) throw new Error("Yapper did not return a category ID for " + category.name + ".");
        created.push(category.name);
        categories.set(category.name.toLowerCase(), parent);
      }
      registered.push({ resource_key: "category_" + category.key, resource_type: "category", external_id: parent.id, name: category.name });
      for (const definition of category.channels) {
        const oldId = oldResources[definition.key];
        const previous = oldId ? channelById.get(oldId) : null;
        let item = previous ?? channels.get(definition.name.toLowerCase());
        const kind = definition.kind === "voice" ? "voice" : "text";
        if (!item) {
          item = await this.api.createChannel(this.serverId, definition.name, kind, parent.id);
          if (!UUID.test(item?.id ?? "")) throw new Error("Yapper did not return a channel ID for " + definition.name + ".");
          created.push(definition.name);
        }
        const privacy = channelPrivacy(definition, mapped.roleIds, [...botRoles]);
        await this.api.editChannel(item.id, {
          name: definition.name, category_id: parent.id, private: privacy.private,
          role_ids: privacy.role_ids, read_only: privacy.read_only,
          post_role_ids: privacy.post_role_ids, slowmode: privacy.slowmode,
        });
        const final = { ...item, name: definition.name, type: kind, category_id: parent.id };
        channels.set(definition.name.toLowerCase(), final);
        channelById.set(item.id, final);
        registered.push({ resource_key: definition.key, resource_type: kind, external_id: item.id, name: definition.name });
      }
    }
    const saved = await this.store.registerResources(this.serverId, registered);
    if (saved !== true) throw new Error("Yapper created channels, but the resource map could not be saved to Supabase.");
    this.roleIds = mapped.roleIds;
    this.resources = Object.fromEntries(registered.map(item => [item.resource_key, item.external_id]));
    const panelResult = await this.publishPermanentPanels();
    await this.publishWelcomePanel();
    const result = {
      backupId: backup.id, categoryCount: YAPPER_SERVER_LAYOUT.length,
      channelCount: YAPPER_SERVER_LAYOUT.reduce((sum, item) => sum + item.channels.length, 0),
      roleCount: YAPPER_ROLE_LAYOUT.length, created, deletedChannelCount, panelResult,
    };
    if (this.config.releaseCommit) {
      this.stateConfig = { ...(this.stateConfig ?? {}), last_release_commit: this.config.releaseCommit };
      await this.store.setState(this.serverId, this.botUserId, this.eventCursor ?? "0", this.stateConfig);
    }
    await this.post("bot_logs", "✅ Snoozer Yapper server setup completed: " + result.categoryCount + " categories, " + result.channelCount + " channels and " + result.roleCount + " mapped roles. Backup: " + backup.id);
    return result;
  }

  async restore(actorId) {
    const backup = await this.store.latestBackup(this.serverId);
    if (!backup?.snapshot || !Array.isArray(backup.snapshot.categories) || !Array.isArray(backup.snapshot.channels)) {
      throw new Error("No usable Yapper server backup exists in Supabase.");
    }
    // The Yapper API cannot roll back messages, role definitions or per-user overwrites.
    // Restore therefore reapplies the managed Snoozer channel/category contract only.
    const result = await this.setup(actorId);
    return { sourceBackup: backup.id, result };
  }


  async publishReleaseIfChanged() {
    const commit = String(this.config.releaseCommit ?? "").trim();
    const previous = String(this.stateConfig?.last_release_commit ?? "").trim();
    if (!commit || !/^[0-9a-f]{7,40}$/i.test(commit)) return false;
    if (!previous) {
      this.stateConfig = { ...(this.stateConfig ?? {}), last_release_commit: commit };
      await this.store.setState(this.serverId, this.botUserId, this.eventCursor ?? "0", this.stateConfig);
      return false;
    }
    if (previous === commit || !this.channel("changelog")) return false;
    const repo = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(this.config.repoSlug ?? "")
      ? this.config.repoSlug : "Truwty/snoozer-uk";
    let title = "Snoozer platform update";
    let description = "A new version of Snoozer has been deployed.";
    try {
      const response = await this.fetcher("https://api.github.com/repos/" + repo + "/commits/" + commit, {
        headers: { Accept: "application/vnd.github+json", "User-Agent": "Snoozer-Yapper-Bot" },
        signal: AbortSignal.timeout(8_000), cache: "no-store",
      });
      if (response.ok) {
        const payload = await response.json();
        const message = String(payload?.commit?.message ?? "").split("\n");
        title = clean(message.shift(), 120) || title;
        description = clean(message.join("\n"), 1200) || "A new version of Snoozer has been deployed.";
      }
    } catch (error) {
      this.logger.warn("[yapper-bot] release details unavailable: " + (error?.message ?? error));
    }
    if(this.communityAnnouncementsEnabled){
      const announcementId=await this.store.createCommunityAnnouncement({
        category:"updates",title,body:description,priority:"normal",source:"system",
        sourceEventKey:"release:"+commit,destinations:["website","discord","yapper"],
      });
      if(!UUID.test(announcementId??""))throw new Error("Supabase did not confirm the shared release announcement.");
      this.stateConfig = { ...(this.stateConfig ?? {}), last_release_commit: commit, last_release_announcement_id: announcementId };
    }else{
      await this.post("changelog","🚀 **"+title+"**\n"+description);
      this.stateConfig = { ...(this.stateConfig ?? {}), last_release_commit: commit };
    }
    await this.store.setState(this.serverId, this.botUserId, this.eventCursor ?? "0", this.stateConfig);
    return true;
  }

  async flushCommunityAnnouncements() {
    if (!this.communityAnnouncementsEnabled) return 0;
    const queue = await this.store.claimCommunityAnnouncementDeliveries("yapper", 5);
    let delivered = 0;
    for (const item of Array.isArray(queue) ? queue : []) {
      try {
        const eventKey = String(item.source_event_key ?? "");
        const channelKey = eventKey.startsWith("release:") ? "changelog"
          : eventKey.startsWith("status-incident:") || eventKey.startsWith("status-update:") ? "service_status"
          : eventKey.startsWith("maintenance:") || eventKey.startsWith("status-maintenance:") ? "maintenance_log"
          : ({ updates: "announcements", events: "events", giveaways: "giveaways" })[item.category];
        const channelId = this.channel(channelKey);
        if (!UUID.test(channelId ?? "")) throw new Error("The Yapper destination channel is not registered: " + clean(channelKey, 60));
        const marker = "SNOOZER_ANNOUNCEMENT:" + item.announcement_id;
        const recent = await this.api.request("/channels/" + channelId + "/messages?limit=100");
        const existing = extractYapperMessages(recent).find(message => String(message?.content ?? "").includes(marker));
        const pinImportant = async message => {
          if (!["important", "critical"].includes(item.priority)) return;
          const messageId = extractYapperMessageId(message);
          if (!UUID.test(messageId ?? "")) {
            this.logger.warn("[yapper-bot] announcement delivered but Yapper returned no message ID to pin.", item.id);
            return;
          }
          try {
            await this.api.pinMessage(channelId, messageId);
          } catch (pinError) {
            this.logger.warn("[yapper-bot] announcement delivered but Yapper could not pin it (check Manage messages permission).", item.id, pinError?.message ?? pinError);
          }
        };
        if (existing) {
          await pinImportant(existing);
          await this.store.finishCommunityAnnouncementDelivery(item.id, true, extractYapperMessageId(existing));
          delivered += 1;
          continue;
        }
        const sent = await this.api.send(channelId,
          "🔔 **" + cleanCommunityText(item.title, 150) + "**\n" + cleanCommunityText(item.body, 1_750) + "\n\n||" + marker + "||");
        await pinImportant(sent);
        await this.store.finishCommunityAnnouncementDelivery(item.id, true, extractYapperMessageId(sent));
        delivered += 1;
      } catch (error) {
        const detail = clean(error?.message ?? "Yapper delivery failed.", 900);
        await this.store.finishCommunityAnnouncementDelivery(item.id, false, null, detail).catch(() => {});
        this.logger.error("[yapper-bot] central announcement delivery failed:", item?.id, detail);
        await this.post("bot_logs", "⚠️ Central announcement delivery failed: " + detail);
      }
    }
    return delivered;
  }
  async flushCommunityPreferenceSync() {
    if (!this.communityAnnouncementsEnabled) return 0;
    let completed = 0;
    const queue = await this.store.claimCommunityPreferenceSync("yapper", 10);
    for (const item of Array.isArray(queue) ? queue : []) {
      try {
        const userId = item.provider_user_id;
        const roleId = this.roleIds["notify_" + item.category];
        if (!UUID.test(userId ?? "") || !UUID.test(roleId ?? "")) throw new Error("The linked member or notification role is not configured.");
        const member = await this.api.getMember(this.serverId, userId);
        const roles = extractYapperMemberRoleIds(member);
        const hasRole = roles.has(String(roleId).toLowerCase());
        if (item.enabled && !hasRole) await this.api.addRole(this.serverId, userId, roleId);
        if (!item.enabled && hasRole) await this.api.removeRole(this.serverId, userId, roleId);
        this.memberCache.delete(userId);
        await this.store.finishCommunityPreferenceSync(item.id, true);
        completed += 1;
      } catch (error) {
        await this.store.finishCommunityPreferenceSync(item.id, false, clean(error?.message ?? "Yapper preference sync failed.", 900)).catch(() => {});
        this.logger.warn("[yapper-bot] community preference sync failed:", item?.id, error?.message ?? error);
      }
    }

    if (Date.now() - this.lastCommunityPreferenceBaselineAt >= 60_000) {
      this.lastCommunityPreferenceBaselineAt = Date.now();
      const baseline = await this.store.communityNotificationPreferenceBaselineTargets("yapper", 20);
      for (const item of Array.isArray(baseline) ? baseline : []) {
        try {
          const roleId = this.roleIds["notify_" + item.category];
          if (!UUID.test(item.provider_user_id ?? "") || !UUID.test(roleId ?? "")) continue;
          const member = await this.api.getMember(this.serverId, item.provider_user_id);
          const roles = extractYapperMemberRoleIds(member);
          await this.store.setCommunityPreferenceFromProvider("yapper", item.provider_user_id, item.category,
            roles.has(String(roleId).toLowerCase()));
        } catch (error) {
          this.logger.warn("[yapper-bot] existing role preference import deferred:", item?.provider_user_id, error?.message ?? error);
        }
      }
    }
    return completed;
  }

  async flushOwnerSupportDispatches() {
    const queue = await this.store.claimOwnerCommunityDispatches("yapper", this.serverId, 5);
    for (const item of Array.isArray(queue) ? queue : []) {
      try {
        if (!UUID.test(item.ticket_id ?? "") || !UUID.test(item.destination_id ?? "") || item.action !== "reply") {
          throw new Error("Invalid Owner support dispatch.");
        }
        const ticket = await this.store.ticketForOwner(this.serverId, item.target_member_id ?? "");
        // The outbox destination is authoritative, but re-read the active ticket before sending.
        if (!ticket || ticket.id !== item.ticket_id || ticket.dm_channel_id !== item.destination_id) {
          throw new Error("Yapper support ticket or destination changed before delivery.");
        }
        const marker = "SNOOZER_OWNER_DISPATCH:" + item.id;
        const history = await this.api.request("/channels/" + item.destination_id + "/messages?limit=50");
        const messages = extractYapperMessages(history);
        let sent = messages.find(message => String(message?.content ?? "").includes(marker));
        if (!sent) {
          const body = cleanCommunityText(item.payload?.body, 1800);
          if (!body) throw new Error("Owner support reply is empty.");
          sent = await this.api.send(item.destination_id, "💬 **Snoozer Support**\n" + body + "\n\n" + marker);
        }
        const messageId = extractYapperMessageId(sent);
        if (!messageId) throw new Error("Yapper did not confirm a provider message ID.");
        await this.store.finishOwnerCommunityDispatch(item.id, true, String(messageId), null);
      } catch (error) {
        await this.store.finishOwnerCommunityDispatch(item.id, false, null, clean(error?.message ?? "Yapper support delivery failed.", 700)).catch(finishError => {
          this.logger.error("[yapper-bot] Owner support dispatch could not be reconciled:", item?.id, finishError?.message ?? finishError);
        });
        this.logger.warn("[yapper-bot] Owner support reply delivery failed:", item?.id, error?.message ?? error);
      }
    }
  }

  async flushAnnouncements() {
    let delivered = 0;
    if (this.channel("maintenance_log")) {
      const queue = await this.store.claimAnnouncements(this.serverId, 5);
      for (const item of Array.isArray(queue) ? queue : []) {
        try {
          const channelId = this.channel(item.channel_key);
          if (!channelId) throw new Error("The destination channel has not been configured yet.");
          await this.api.send(channelId, "🔔 **" + clean(item.title, 150) + "**\n" + clean(item.body, 1800));
          await this.store.finishAnnouncement(item.id, true);
          delivered += 1;
        } catch (error) {
          await this.store.finishAnnouncement(item.id, false, clean(error?.message ?? "Delivery failed.", 900)).catch(() => {});
          this.logger.error("[yapper-bot] legacy announcement delivery failed:", error?.message ?? error);
          await this.post("bot_logs", "⚠️ Legacy announcement delivery failed for " + clean(item.channel_key, 60) + ": " + clean(error?.message ?? error, 500));
        }
      }
    }
    if (this.communityAnnouncementsEnabled) {
      try { await this.flushCommunityAnnouncements(); }
      catch (error) { this.logger.error("[yapper-bot] central announcement queue failed:", error?.message ?? error); }
      try { await this.flushCommunityPreferenceSync(); }
      catch (error) { this.logger.warn("[yapper-bot] community preference queue failed:", error?.message ?? error); }
    }
    return delivered;
  }

  async upsertPanel(channelId, key, embed, components) {
    if (!UUID.test(channelId ?? "")) return "skipped";
    const marker = "SNOOZER_YAPPER_PANEL:" + key + ":v1";
    const recent = await this.api.request("/channels/" + channelId + "/messages?limit=100");
    const messages = extractYapperMessages(recent);
    const existing = messages.find(message => {
      const authorId = message?.author_id ?? message?.author?.id ?? message?.author?.user_id;
      const belongsToBot = Boolean(authorId) && String(authorId) === String(this.botUserId);
      return belongsToBot && (Array.isArray(message?.embeds) ? message.embeds : [])
        .some(item => String(item?.footer?.text ?? "").includes(marker));
    });
    const label = String(embed.title ?? "Community");
    const body = {
      embeds: [{
        ...embed,
        footer: { ...(embed.footer ?? {}), text: "Snoozer · " + label + " · " + marker },
      }],
      components,
    };
    if (existing?.id) {
      await this.api.editMessage(channelId, existing.id, body);
      return "updated";
    }
    const posted = await this.api.send(channelId, "", body);
    // A successful POST is a published panel even if Yapper omits its ID in the response.
    // Accept the documented and common response envelopes rather than requiring top-level id.
    const postedId = extractYapperMessageId(posted);
    if (postedId) return "posted";
    const confirmation = await this.api.request("/channels/" + channelId + "/messages?limit=100").catch(() => null);
    const confirmedMessages = extractYapperMessages(confirmation);
    const confirmed = confirmedMessages.find(message => {
      const authorId = message?.author_id ?? message?.author?.id ?? message?.author?.user_id;
      return String(authorId ?? "") === String(this.botUserId) && (Array.isArray(message?.embeds) ? message.embeds : []).some(item => String(item?.footer?.text ?? "").includes(marker));
    });
    if (confirmed?.id) return "posted";
    return "posted";
  }

  async publishPermanentPanels() {
    const channel = (key, fallback = key) => UUID.test(this.channel(key) ?? "")
      ? "<#" + this.channel(key) + ">" : "#" + fallback;
    const link = (label, url, emoji) => ({
      type: "button", style: "link", label, url, ...(emoji ? { emoji } : {}),
    });
    const button = (label, customId, style = "secondary", emoji) => ({
      type: "button", style, label, custom_id: customId, ...(emoji ? { emoji } : {}),
    });
    const row = (...components) => ({ type: "row", components });
    const definitions = [
      ["getting_started", "getting_started", {
        title: "Start here · Welcome to Snoozer",
        description: "New to Snoozer? Follow this quick route to set up your account, choose what you hear about and find the right place to talk.",
        color: 0x8b72d9,
        fields: [
          { name: "01 · Read the basics", value: "Start in " + channel("rules") + " and check " + channel("announcements") + " for official news." },
          { name: "02 · Set up your account", value: "Sign in at https://snoozer.uk and open Studio to customise your profile." },
          { name: "03 · Choose notifications", value: "Use /snoozer-role updates, /snoozer-role events or /snoozer-role giveaways to toggle optional notifications." },
          { name: "04 · Join the community", value: "Introduce yourself in " + channel("introductions") + ", chat in " + channel("general") + ", or share your page in " + channel("creator_showcase") + "." },
          { name: "Find the right channel", value: "Ideas: " + channel("suggestions") + " · Bugs: " + channel("bug_reports") + "\nHelp: " + channel("ticket_panel", "open-a-ticket") + " · Events: " + channel("events") + "\nService updates: " + channel("service_status", "service-status") + "." },
        ],
      }, [
        row(
          link("Open Snoozer", "https://snoozer.uk", "🌐"),
          link("Open Studio", "https://snoozer.uk/studio", "✨"),
          link("Help Centre", HELP_CENTRE_URL, "📚"),
          link("Service status", "https://status.snoozer.uk", "🟢"),
        ),
        row(button("Manage roles", "member:roles", "secondary", "🎭"), button("Open support", "ticket:start", "primary", "🎫")),
      ]],
      ["member_hub", "member_hub", {
        title: "Snoozer Member Hub",
        description: "Useful account links and self-service community options. Yapper account linking is not currently connected to Snoozer, so sign in to the website separately.",
        color: 0x8b72d9,
        fields: [
          { name: "Account and profile", value: "Sign in at https://snoozer.uk/sign-in, then open Studio to edit and publish your profile." },
          { name: "Premium", value: "View current plans and benefits at https://snoozer.uk/pricing. Community roles are not automatically linked to Yapper accounts." },
          { name: "Self-service notifications", value: "Toggle Snoozer Updates, Community Events and Giveaways with the buttons below or /snoozer-role." },
          { name: "Creator and support", value: "For help with your account or Creator access, use /snoozer-ticket to contact the Snoozer team privately." },
        ],
      }, [
        row(link("Link / manage account", "https://snoozer.uk/studio", "🔗"), link("Premium plans", "https://snoozer.uk/pricing", "💎")),
        row(button("Profile", "member:profile", "secondary", "👤"), button("Premium", "member:premium", "secondary", "💎")),
        row(button("Snoozer Updates", "member:role:updates", "secondary", "🔔"), button("Events", "member:role:events", "secondary", "📅"), button("Giveaways", "member:role:giveaways", "secondary", "🎉")),
      ]],
      ["rules", "rules", {
        title: "Snoozer Community Rules",
        description: "Welcome to Snoozer. Keep the community useful, safe and welcoming for everyone. By participating, you agree to follow these rules and Yapper's Terms and Community Guidelines.",
        color: 0x8b72d9,
        fields: [
          { name: "1 · Be respectful", value: "Treat members fairly. Harassment, hate speech, threats, discrimination and targeted abuse are not allowed." },
          { name: "2 · Keep it safe", value: "No scams, phishing, malicious links, impersonation, malware or attempts to steal accounts." },
          { name: "3 · Protect privacy", value: "Never post passwords, authentication codes, payment details, private messages or another person's personal information." },
          { name: "4 · Use the right channels", value: "Keep messages relevant. Avoid spam, flooding, mass mentions and repeatedly posting the same content." },
          { name: "5 · Appropriate content", value: "No explicit sexual content, illegal content or material that promotes real-world harm." },
          { name: "6 · Promotion and contact", value: "Share projects in the appropriate channels. Do not send unsolicited promotional or suspicious direct messages." },
          { name: "7 · Follow staff direction", value: "Respect moderator instructions. Use a private support ticket to appeal a moderation decision or report a concern." },
        ],
      }, [
        row(link("Yapper Terms", "https://www.yapper.website/terms", "📜"), link("Community Guidelines", "https://www.yapper.website/guidelines", "🛡️")),
      ]],
      ["faq", "faq", {
        title: "Snoozer · Frequently Asked Questions",
        description: "Quick answers for the most common account and community questions.",
        color: 0x438f9b,
        fields: [
          { name: "How do I sign in?", value: "Visit https://snoozer.uk/sign-in. Yapper account linking is not currently available on Snoozer." },
          { name: "How do I edit my profile?", value: "Sign in at https://snoozer.uk and open Studio to customise and publish your profile." },
          { name: "How do I check Premium?", value: "See plans and benefits at https://snoozer.uk/pricing." },
          { name: "Where do I get support?", value: "Run /snoozer-ticket account | subject | details, or visit " + HELP_CENTRE_URL + ". Never share credentials or payment details." },
          { name: "Where can I check outages?", value: "Live uptime, incidents and maintenance are shown at https://status.snoozer.uk and in " + channel("service_status", "service-status") + "." },
          { name: "How do I report a bug or suggest a feature?", value: "Use /snoozer-bug title | details or /snoozer-suggest title | details. Do not post private account information." },
        ],
      }, [
        row(link("Open Help Centre", HELP_CENTRE_URL, "📚"), link("Service status", "https://status.snoozer.uk", "🟢")),
      ]],
      ["service_status", "service_status", {
        title: "Snoozer Service Status",
        description: "This channel carries Snoozer service health updates, incident notices, planned maintenance and recovery announcements. For current component status and incident history, use the live status page.",
        color: 0x438f9b,
        fields: [
          { name: "Live status", value: "https://status.snoozer.uk", inline: true },
          { name: "Help Centre", value: HELP_CENTRE_URL, inline: true },
        ],
      }, [
        row(link("View live status", "https://status.snoozer.uk", "🟢"), link("Get help", HELP_CENTRE_URL, "📚")),
      ]],
      ["ticket_panel", "ticket_panel", {
        title: "Snoozer Support Desk",
        description: "Need help? Use the button for the ticket format, then submit your request with /snoozer-ticket. Tickets are handled privately by DM.\n\nNever share passwords, authentication codes or payment card details.",
        color: 0x438f9b,
        fields: [{ name: "Available categories", value: "Account · Billing · Technical · Bug · Report · General" }],
      }, [
        row(button("Open support instructions", "ticket:start", "primary", "🎫"), link("Help Centre", HELP_CENTRE_URL, "📚")),
      ]],
      ["bot_control", "bot_control", {
        title: "Snoozer Administration",
        description: "Private staff controls for support, moderation, community and server management. Staff permissions are checked again when a button is used.",
        color: 0x596579,
        fields: [
          { name: "Support", value: "Review the ticket queue and close or reply to requests." },
          { name: "Moderation", value: "Review reports, appeals and moderation history." },
          { name: "Server", value: "Publish or refresh permanent panels and create a structure backup." },
        ],
      }, [
        row(
          button("Ticket queue", "admin:tickets", "secondary", "🎫"),
          button("Appeals", "admin:appeals", "secondary", "⚖️"),
          button("Moderation help", "admin:moderation", "secondary", "🛡️"),
          button("Create backup", "admin:backup", "secondary", "💾"),
          button("Refresh panels", "admin:refresh", "primary", "🔄"),
        ),
      ]],
      ["events", "events", {
        title: "Snoozer Community Events",
        description: "Community events, scheduled activities and reminders are published here. Check the event post for the date, details and how to take part.",
        color: 0x438f9b,
        fields: [{ name: "Hosting an event?", value: "Approved Event Hosts and staff can publish an event with /snoozer-event title | 2026-12-05T18:00:00Z | details." }],
      }, [row(button("How events work", "event:info", "secondary", "📅"))]],
      ["giveaways", "giveaways", {
        title: "Snoozer Giveaways",
        description: "Official community giveaways and winner announcements are posted here. Each giveaway post will contain its own eligibility and entry instructions.",
        color: 0xc69a43,
        fields: [{ name: "Stay safe", value: "Snoozer will never ask for your password, login code or payment card details to enter a giveaway." }],
      }, [row(button("Giveaway information", "giveaway:info", "secondary", "🎉"))]],
      ["suggestions", "suggestions", {
        title: "Have an idea for Snoozer?",
        description: "Submit a feature suggestion and let the community discuss it. Keep the suggestion clear and explain the problem it solves.",
        color: 0x43a982,
        fields: [{ name: "How to submit", value: "Run /snoozer-suggest title | details. Your suggestion is stored and shared with the Snoozer team." }],
      }, [row(button("Submit suggestion", "suggestion:open", "primary", "💡"))]],
      ["bug_reports", "bug_reports", {
        title: "Report a Snoozer bug",
        description: "Submit reproducible steps so the team can investigate. Do not include passwords, authentication codes or private account information.",
        color: 0xd65a68,
        fields: [{ name: "How to report", value: "Run /snoozer-bug title | details. Include what you expected, what happened and the steps to reproduce it." }],
      }, [row(button("Submit bug report", "bug:open", "primary", "🐛"))]],
      ["polls_votes", "polls_votes", {
        title: "Community polls",
        description: "Take part in official Snoozer community polls and check the results in the published poll post.",
        color: 0x4d91c9,
        fields: [{ name: "Staff polls", value: "Authorised staff can create a Yes/No poll with /snoozer-poll title | question." }],
      }, [
        row(button("How voting works", "poll:info", "secondary", "📊"), button("Create staff poll", "poll:create", "secondary", "➕")),
      ]],
    ];

    const result = { total: definitions.length, posted: 0, updated: 0, skipped: 0, errors: [] };
    for (const [key, resourceKey, embed, components] of definitions) {
      try {
        const status = await this.upsertPanel(this.channel(resourceKey), key, embed, components);
        if (status === "posted") result.posted += 1;
        else if (status === "updated") result.updated += 1;
        else result.skipped += 1;
      } catch (error) {
        result.errors.push(key + ": " + clean(error?.message ?? "Panel could not be published.", 180));
        this.logger.error("[yapper-bot] panel " + key + " failed:", error?.message ?? error);
      }
    }
    if (result.errors.length) {
      await this.post("bot_logs", "⚠️ Permanent panel refresh completed with " + result.errors.length + " error(s): " + result.errors.join(" · ").slice(0, 1_000));
    } else {
      await this.post("bot_logs", "✅ Permanent panel refresh completed: " + result.posted + " published, " + result.updated + " updated, " + result.total + " ready.");
    }
    return result;
  }

  async reportHealth(status, detail) {
    const stamp = new Date().toISOString();
    const safeDetail = clean(detail, 700);
    const label = status === "online" || status === "recovered" ? "🟢" : status === "degraded" ? "🟠" : "🔴";
    const message = label + " **Yapper bot " + clean(status, 30) + "**\n" + safeDetail + "\n" + stamp;
    const results = await Promise.allSettled([this.post("bot_logs", message), this.post("health_monitor", message)]);
    return results.every(result => result.status === "fulfilled");
  }

  async upsertTrackedMessage(channelKey, stateKey, marker, content) {
    const channelId = this.channel(channelKey);
    if (!UUID.test(channelId ?? "")) throw new Error("The " + channelKey + " channel is not registered.");
    let messageId = this.stateConfig?.[stateKey];
    if (UUID.test(messageId ?? "")) {
      try {
        await this.api.editMessage(channelId, messageId, { content });
        return "updated";
      } catch (error) {
        if (error?.status !== 404) throw error;
        messageId = null;
      }
    }
    const recent = await this.api.request("/channels/" + channelId + "/messages?limit=100").catch(() => null);
    const messages = extractYapperMessages(recent);
    const existing = messages.find(message => {
      const authorId = message?.author_id ?? message?.author?.id ?? message?.author?.user_id;
      return String(authorId ?? "") === String(this.botUserId) && String(message?.content ?? "").includes(marker);
    });
    if (existing?.id && UUID.test(existing.id)) {
      await this.api.editMessage(channelId, existing.id, { content });
      messageId = existing.id;
    } else {
      const posted = await this.api.send(channelId, content);
      messageId = extractYapperMessageId(posted);
    }
    if (messageId) {
      this.stateConfig = { ...(this.stateConfig ?? {}), [stateKey]: messageId };
      await this.store.setState(this.serverId, this.botUserId, this.eventCursor ?? "0", this.stateConfig);
    }
    return existing ? "updated" : "posted";
  }

  async publishWelcomePanel() {
    await this.post("welcome", [
      "**Welcome to the Snoozer community.** 👋",
      "Start with #rules, then visit #getting-started and #member-hub.",
      "For support, run /snoozer-ticket to open a private DM ticket. Never post passwords, login codes or full payment details.",
      "The product roadmap is in #roadmap. Live incidents: https://status.snoozer.uk.",
    ].join("\n"));
  }

  async welcome(event) {
    const userId = event.user_id;
    if (!UUID.test(userId ?? "")) return;
    try { if (this.roleIds.member) await this.api.addRole(this.serverId, userId, this.roleIds.member); }
    catch (error) { this.logger.warn("[yapper-bot] default Member role assignment failed: " + error.message); await this.post("bot_logs", "⚠️ Default Member role assignment failed for " + userId + ": " + clean(error?.message ?? error, 300)); }
    const sent = await this.post("welcome", "Welcome **" + clean(event.username, 80) + "** to Snoozer! 👋 Read #rules, visit #getting-started and #member-hub, then introduce yourself in #introductions. Need help? Use /snoozer-ticket for a private DM support ticket.");
    if (sent) await this.post("bot_logs", "👋 Welcomed " + clean(event.username, 80) + " (" + userId + ") and applied the default Member role where available.");
  }
  async goodbye(event) {
    await this.post("goodbye", "👋 **" + clean(event.username, 80) + "** has left the Snoozer community. Thanks for being part of it.");
  }

  async openTicket(event, args) {
    const [categoryRaw, subjectRaw, ...detailParts] = split(args);
    const author = event.author_id ?? event.user_id;
    const categories = ["account", "billing", "technical", "bug", "report", "general"];
    if (!categoryRaw || !subjectRaw || !detailParts.length) {
      await this.api.dmSend(author, "To open a ticket, run /snoozer-ticket category | subject | details in the Snoozer server. Categories: account, billing, technical, bug, report or general.");
      return;
    }
    const category = categories.includes(categoryRaw.toLowerCase()) ? categoryRaw.toLowerCase() : "general";
    const subject = clean(subjectRaw, 120);
    const details = clean(detailParts.join(" | "), 1500);
    if (subject.length < 4 || details.length < 4) throw new Error("Subject and details must each contain at least 4 characters.");
    const dm = await this.api.openDm(author);
    if (!UUID.test(dm?.channel_id ?? "")) throw new Error("Yapper could not open a DM. Check your DM settings and retry.");
    const result = await this.store.openTicket({ serverId: this.serverId, ownerId: author, dmChannelId: dm.channel_id, category, subject, details });
    const ticket = result?.ticket;
    if (!ticket?.id) throw new Error("The ticket could not be saved to Supabase.");
    if (!result.created) {
      await this.api.send(dm.channel_id, "You already have an active Snoozer ticket (" + ticket.id + "). Reply here to continue.");
      return;
    }
    await this.api.send(dm.channel_id, "✅ **Your Snoozer support ticket is open.**\nTicket: " + ticket.id + "\nCategory: " + category + "\nSubject: " + subject + "\n\nReply to this DM to send messages to the support team. Never send passwords, login codes or full payment details.");
    await this.post("ticket_queue", "🎫 **New support ticket**\nID: " + ticket.id + "\nFrom: " + author + "\nCategory: " + category + "\nSubject: " + subject + "\n" + clean(details, 1150), {
      components: [{ type: "row", components: [
        { type: "button", style: "success", label: "Claim", custom_id: "ticket:claim:" + ticket.id },
        { type: "button", style: "danger", label: "Close", custom_id: "ticket:close:" + ticket.id },
      ]}],
    });
  }

  async handleDm(event) {
    const user = event.author_id;
    if (!UUID.test(user ?? "") || user === this.botUserId) return;
    const ticket = await this.store.ticketForOwner(this.serverId, user);
    if (!ticket || ticket.dm_channel_id !== event.channel_id) {
      await this.api.send(event.channel_id, "This is Snoozer support. To open a ticket, return to the Snoozer server and run /snoozer-ticket category | subject | details.");
      return;
    }
    const body = clean(event.content, 2000);
    if (!body) return;
    await this.store.appendTicketMessage(ticket.id, user, "member", body);
    await this.post("ticket_queue", "📩 **Ticket reply received**\nTicket: " + ticket.id + "\nMember: " + user + "\n" + clean(body, 1650));
    await this.api.send(event.channel_id, "Your message has been sent to Snoozer support.");
  }

  async ticketQueue(event) {
    await this.requireStaff(event);
    const queue = await this.store.ticketQueue(this.serverId, 30);
    await this.api.send(event.channel_id, Array.isArray(queue) && queue.length
      ? "**Open Snoozer support tickets**\n" + queue.slice(0, 20).map(item => "• " + item.id + " · " + clean(item.priority, 20).toUpperCase() + " · " + clean(item.subject, 100) + " · " + item.owner_id).join("\n")
      : "There are no open support tickets.");
  }

  async ticketReply(event, args) {
    const actor = await this.requireStaff(event);
    const [id, ...parts] = split(args);
    const message = clean(parts.join(" | "), 1900);
    if (!UUID.test(id ?? "") || !message) throw new Error("Usage: /snoozer-ticket-reply ticket-uuid | message.");
    const queue = await this.store.ticketQueue(this.serverId, 100);
    const ticket = (Array.isArray(queue) ? queue : []).find(item => item.id === id);
    if (!ticket) throw new Error("That ticket is not in the active queue.");
    const active = await this.store.ticketForOwner(this.serverId, ticket.owner_id);
    if (!active) throw new Error("Ticket is no longer open.");
    await this.api.send(active.dm_channel_id, "💬 **Snoozer Support**\n" + message);
    await this.store.appendTicketMessage(id, actor, "staff", message);
    await this.store.ticketAction(id, actor, "waiting_member");
  }

  async ticketClose(event, id) {
    const actor = await this.requireStaff(event);
    if (!UUID.test(id ?? "")) throw new Error("Invalid ticket ID.");
    const queue = await this.store.ticketQueue(this.serverId, 100);
    const ticket = (Array.isArray(queue) ? queue : []).find(item => item.id === id);
    if (!ticket) throw new Error("That ticket is not in the active queue.");
    const active = await this.store.ticketForOwner(this.serverId, ticket.owner_id);
    await this.store.ticketAction(id, actor, "close");
    if (active?.dm_channel_id) await this.api.send(active.dm_channel_id, "✅ Your Snoozer support ticket has been closed. You can open another ticket from the server.");
    await this.post("ticket_queue", "✅ Ticket " + id + " was closed by " + actor + ".");
  }

  async submit(event, args, kind) {
    const [titleRaw, ...bodyParts] = split(args);
    const title = clean(titleRaw, 140);
    const body = clean(bodyParts.join(" | "), 5000);
    if (title.length < 4 || body.length < 10) throw new Error("Usage: /snoozer-" + (kind === "bug" ? "bug" : "suggest") + " title | details (10–1,600 characters).");
    const entry = await this.store.createSubmission({ serverId: this.serverId, kind, authorId: event.author_id, title, body });
    const key = kind === "bug" ? "bug_reports" : "suggestions";
    const posted = await this.post(key, (kind === "bug" ? "🐛 **Bug report — " : "💡 **Suggestion — ") + title + "**\n" + body, {
      components: [{ type: "row", components: [
        { type: "button", style: "success", label: "Support", custom_id: "vote:" + entry.id + ":up" },
        { type: "button", style: "danger", label: "Not for me", custom_id: "vote:" + entry.id + ":down" },
      ]}],
    });
    if (posted?.id) await this.store.setSubmissionMessage(entry.id, this.channel(key), posted.id);
    await this.api.dmSend(event.author_id, "✅ Your " + kind + " has been submitted to the Snoozer community team.");
  }

  async poll(event, args) {
    const actor = await this.requireStaff(event);
    const [titleRaw, ...questionParts] = split(args);
    const title = clean(titleRaw, 140);
    const question = clean(questionParts.join(" | "), 500);
    if (title.length < 4 || question.length < 10) throw new Error("Usage: /snoozer-poll title | question.");
    const entry = await this.store.createSubmission({ serverId: this.serverId, kind: "poll", authorId: actor, title, body: question });
    const posted = await this.post("polls_votes", "📊 **" + title + "**\n" + question, {
      components: [{ type: "row", components: [
        { type: "button", style: "success", label: "Yes", custom_id: "vote:" + entry.id + ":yes" },
        { type: "button", style: "danger", label: "No", custom_id: "vote:" + entry.id + ":no" },
      ]}],
    });
    if (posted?.id) await this.store.setSubmissionMessage(entry.id, this.channel("polls_votes"), posted.id);
  }

  async moderate(event, command, args) {
    const actor = await this.requireModerator(event, ["snoozer-ban", "snoozer-unban"].includes(command));
    const [targetRaw, timeRaw, ...rest] = split(args);
    const target = parseId(targetRaw);
    if (!target) throw new Error("Supply the target member's Yapper UUID.");
    if (command === "snoozer-unban") {
      await this.api.unban(this.serverId, target);
      const record = await this.store.createCase({ serverId: this.serverId, targetId: target, moderatorId: actor, action: "unban", reason: "Unban requested by staff." });
      await this.post("moderation_log", "✅ Member " + target + " was unbanned by " + actor + ". Case: " + (record?.id ?? "recorded"));
      return;
    }
    const duration = command === "snoozer-timeout" ? Number(timeRaw) : null;
    const reason = clean((command === "snoozer-timeout" ? rest : [timeRaw, ...rest]).join(" | "), 1000);
    if (reason.length < 3) throw new Error("Provide a moderation reason of at least 3 characters.");
    let record;
    if (command === "snoozer-warn") {
      record = await this.store.createCase({ serverId: this.serverId, targetId: target, moderatorId: actor, action: "warn", reason });
    } else if (command === "snoozer-timeout") {
      if (!Number.isInteger(duration) || duration < 1 || duration > 43200) throw new Error("Timeout must be 1 to 43,200 minutes.");
      await this.api.timeout(this.serverId, target, duration, reason);
      record = await this.store.createCase({ serverId: this.serverId, targetId: target, moderatorId: actor, action: "timeout", reason, durationMinutes: duration });
    } else if (command === "snoozer-kick") {
      await this.api.kick(this.serverId, target);
      record = await this.store.createCase({ serverId: this.serverId, targetId: target, moderatorId: actor, action: "kick", reason });
    } else if (command === "snoozer-ban") {
      await this.api.ban(this.serverId, target);
      record = await this.store.createCase({ serverId: this.serverId, targetId: target, moderatorId: actor, action: "ban", reason });
    }
    const caseId = record?.id ?? "not returned";
    await this.post("moderation_log", "🛡️ **" + command.replace("snoozer-", "").toUpperCase() + "**\nTarget: " + target + "\nModerator: " + actor + "\nCase: " + caseId + "\nReason: " + reason + (duration ? "\nDuration: " + duration + " minutes" : ""));
    await this.api.dmSend(target, "A Snoozer moderation action was applied to your Yapper account. Case ID: " + caseId + ". To appeal, use /snoozer-appeal " + caseId + " | your reason.").catch(() => {});
  }

  async createEvent(event, args) {
    const actor = event.author_id;
    if (!await this.hasRole(actor, ["admin", "community_manager", "event_host"])) {
      throw new Error("The Snoozer Admin, Community Manager or Event Host role is required.");
    }
    const [titleRaw, dateRaw, ...detailsParts] = split(args);
    const title = clean(titleRaw, 140);
    const isoDate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(dateRaw);
    const scheduledAt = new Date(dateRaw);
    const details = clean(detailsParts.join(" | "), 1400);
    if (title.length < 4 || !isoDate || Number.isNaN(scheduledAt.getTime()) || scheduledAt.getTime() < Date.now() - 60_000 || details.length < 10) {
      throw new Error("Usage: /snoozer-event title | 2026-12-05T18:00:00Z | details. Use a future ISO-8601 date and time.");
    }
    const record = await this.store.createSubmission({
      serverId: this.serverId, kind: "event", authorId: actor, title, body: details,
      metadata: { scheduled_at: scheduledAt.toISOString(), timezone: "UTC" },
    });
    if(this.communityAnnouncementsEnabled){
      await this.store.createCommunityAnnouncement({
        category:"events",title,body:"When: "+scheduledAt.toISOString()+"\nHosted by: "+actor+"\n\n"+details,
        priority:"normal",source:"yapper",sourceActorId:actor,sourceEventKey:"yapper-event:"+record.id,
        destinations:["website","discord","yapper"],
      });
      await this.api.send(event.channel_id, "✅ Event recorded and queued for the Snoozer website, Discord and Yapper. Reference: " + record.id + ".");
    }else{
      await this.post("events", "📅 **" + title + "**\nWhen: " + scheduledAt.toISOString() + "\nHosted by: " + actor + "\n\n" + details);
      await this.api.send(event.channel_id, "✅ Event published and recorded as " + record.id + ".");
    }
  }

  async publishRoadmap() {
    const url = this.config.roadmapUrl ?? "https://raw.githubusercontent.com/Truwty/snoozer-uk/main/docs/roadmap.json";
    const response = await this.fetcher(url, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
    if (!response.ok) throw new Error("Snoozer roadmap fetch failed with HTTP " + response.status + ".");
    const roadmap = await response.json();
    const entries = Array.isArray(roadmap?.features) ? roadmap.features : Array.isArray(roadmap?.items) ? roadmap.items : [];
    const current = entries.filter(item => ["planned", "in_progress", "in-progress", "approved", "blocked"].includes(String(item.status ?? "").toLowerCase())).slice(0, 10);
    const statusLabel = status => ({ planned: "Planned", approved: "Approved", in_progress: "In progress", "in-progress": "In progress", blocked: "Blocked" })[String(status ?? "").toLowerCase()] ?? "Planned";
    const text = current.length
      ? current.map((item, index) => (index + 1) + ". **" + clean(item.title ?? item.name, 65) + "** — " + statusLabel(item.status) + "\n" + clean(item.summary ?? item.description, 85)).join("\n\n")
      : "There are no active roadmap goals at the moment.";
    const marker = "SNOOZER_YAPPER_ROADMAP:v1";
    await this.upsertTrackedMessage("roadmap", "roadmap_message_id", marker, "🗺️ **Snoozer roadmap**\n" + text + "\n\nThe roadmap is refreshed automatically as Snoozer priorities change.\n||" + marker + "||");
  }
  async publishStatus() {
    await this.post("service_status", "🟢 **Snoozer service status**\nCurrent incidents and service health: https://status.snoozer.uk");
  }
  async changelog(event, args) {
    const actor = await this.requireStaff(event);
    const [titleRaw, ...bodyParts] = split(args);
    const title = clean(titleRaw, 100);
    const body = clean(bodyParts.join(" | "), 1800);
    if (title.length < 4 || body.length < 10) throw new Error("Usage: /snoozer-changelog title | details.");
    if (!this.communityAnnouncementsEnabled) {
      await this.post("changelog", "📰 **Snoozer update — " + title + "**\n" + body + "\n\nPublished by " + actor + ".");
      return;
    }
    const id = await this.store.createCommunityAnnouncement({
      category:"updates",title,body,priority:"normal",source:"yapper",sourceActorId:actor,
      destinations:["website","discord","yapper"],
    });
    if (!UUID.test(id ?? "")) throw new Error("Supabase did not return a valid announcement reference.");
    await this.api.send(event.channel_id, "✅ Changelog announcement queued for all selected destinations. Reference: " + id + ".");
  }
  async toggleRole(event, args) {
    const key = clean(args, 30).toLowerCase();
    const mapping = { updates: "notify_updates", events: "notify_events", giveaways: "notify_giveaways" };
    const role = mapping[key];
    if (!role || !this.roleIds[role]) throw new Error("Choose one: updates, events or giveaways.");
    const user = event.author_id;
    const member = await this.member(user);
    const enabled = !((member.roles ?? []).includes(this.roleIds[role]));
    if (!enabled) {
      await this.api.removeRole(this.serverId, user, this.roleIds[role]);
      await this.api.send(event.channel_id, "🔕 " + key + " notifications disabled.");
    } else {
      await this.api.addRole(this.serverId, user, this.roleIds[role]);
      await this.api.send(event.channel_id, "🔔 " + key + " notifications enabled.");
    }
    this.memberCache.delete(user);
    if(this.communityAnnouncementsEnabled){
      await this.store.setCommunityPreferenceFromProvider("yapper",user,key,enabled).catch(error=>{
        this.logger.warn("[yapper-bot] could not persist community preference",error?.message??error);
      });
    }
  }
  async caseHistory(event, args) {
    await this.requireStaff(event);
    const target = parseId(args);
    if (!target) throw new Error("Usage: /snoozer-case-history member-uuid.");
    const cases = await this.store.caseHistory(this.serverId, target, 6);
    await this.api.send(event.channel_id, Array.isArray(cases) && cases.length
      ? "**Moderation history for " + target + "**\n" + cases.map(item => "• #" + item.case_number + " " + item.action + " — " + clean(item.reason, 180)).join("\n")
      : "No moderation cases were found for that member.");
  }
  async openAppeal(event, args) {
    const [raw, ...reasonParts] = split(args);
    const id = parseId(raw);
    const reason = clean(reasonParts.join(" | "), 2000);
    if (!id || reason.length < 15) throw new Error("Usage: /snoozer-appeal case-uuid | reason (at least 15 characters).");
    const appeal = await this.store.createAppeal(id, event.author_id, reason);
    await this.post("appeals_queue", "⚖️ **New moderation appeal**\nAppeal: " + appeal.id + "\nCase: " + id + "\nMember: " + event.author_id + "\n" + reason);
    await this.api.dmSend(event.author_id, "Your Snoozer moderation appeal has been submitted for staff review.");
  }
  async appeals(event) {
    await this.requireStaff(event);
    const queue = await this.store.appealQueue(12);
    await this.api.send(event.channel_id, Array.isArray(queue) && queue.length
      ? "**Pending appeals**\n" + queue.map(item => "• " + item.id + " · case #" + item.case_number + " · " + item.appellant_id).join("\n")
      : "There are no pending moderation appeals.");
  }


  async reviewAppeal(event, args) {
    const actor = await this.requireStaff(event);
    const [rawId, rawDecision, ...responseParts] = split(args);
    const id = parseId(rawId);
    const decision = String(rawDecision ?? "").toLowerCase();
    const response = clean(responseParts.join(" | "), 2000);
    if (!id || !["accepted", "rejected"].includes(decision)) {
      throw new Error("Usage: /snoozer-appeal-review appeal-uuid | accepted or rejected | response.");
    }
    const reviewed = await this.store.reviewAppeal(id, actor, decision, response);
    await this.post("appeals_queue", "⚖️ Appeal " + id + " was " + decision + " by " + actor + ".\n" + response);
    await this.api.dmSend(reviewed.appellant_id, "Your Snoozer moderation appeal was " + decision + ".\n" + (response || "The staff team has reviewed your appeal."));
  }

  async onMessage(event) {
    if (!event || !UUID.test(event.author_id ?? "") || event.author_id === this.botUserId) return;
    if (!event.server_id) return this.handleDm(event);
    if (event.server_id !== this.serverId || !event.channel_id) return;
    let command = clean(event.command, 40).toLowerCase();
    let args = clean(event.args, 2000);
    if (!command) {
      const match = String(event.content ?? "").match(/^[/!]([a-z0-9_-]{1,40})(?:\s+([\s\S]*))?$/i);
      if (!match) return;
      command = match[1].toLowerCase();
      args = match[2] ?? "";
    }
    if (!command.startsWith("snoozer-")) return;
    try {
      switch (command) {
        case "snoozer-help": await this.api.send(event.channel_id, HELP); break;
        case "snoozer-panels": {
          await this.requireAdmin(event);
          const result = await this.publishPermanentPanels();
          const completed = result.posted + result.updated;
          const summary = "✅ Snoozer panels refreshed.\nPublished: " + result.posted
            + "\nUpdated: " + result.updated + "\nTotal ready: " + completed + "/" + result.total
            + (result.skipped ? "\nSkipped (channel not registered): " + result.skipped : "")
            + (result.errors.length ? "\nErrors:\n" + result.errors.join("\n") : "");
          await this.api.send(event.channel_id, summary.slice(0, 1_900));
          break;
        }
        case "snoozer-setup": {
          const actor = await this.requireAdmin(event);
          const result = await this.setup(actor, { preserveChannelId: event.channel_id });
          await this.api.send(event.channel_id,
            "✅ Snoozer server reset and setup completed.\nPreserved command channel: " + event.channel_id
            + "\nOther channels deleted: " + result.deletedChannelCount
            + "\nCategories: " + result.categoryCount + "\nSnoozer channels: " + result.channelCount
            + "\nMapped roles: " + result.roleCount + "\nBackup: " + result.backupId
            + "\nPanels ready: " + (result.panelResult.posted + result.panelResult.updated) + "/" + result.panelResult.total
            + (result.panelResult.errors.length ? "\nPanel errors: " + result.panelResult.errors.length : "")
            + "\nExisting categories and roles were left in place.");
          break;
        }
        case "snoozer-rebuild": {
          const actor = await this.requireAdmin(event);
          const result = await this.setup(actor);
          await this.api.send(event.channel_id,
            "✅ Snoozer layout reconciled without deleting unrelated channels.\nCategories: " + result.categoryCount
            + "\nChannels: " + result.channelCount + "\nMapped roles: " + result.roleCount + "\nBackup: " + result.backupId);
          break;
        }
        case "snoozer-backup": {
          const actor = await this.requireAdmin(event);
          const result = await this.createBackup(actor);
          await this.api.send(event.channel_id, "✅ Backup saved: " + result.id + " · " + result.categories + " categories · " + result.channels + " channels · " + result.roles + " roles.");
          break;
        }
        case "snoozer-restore": {
          const actor = await this.requireAdmin(event);
          const result = await this.restore(actor);
          await this.api.send(event.channel_id, "✅ Snoozer-managed layout restored from backup reference " + result.sourceBackup + ". Unmanaged channels were preserved.");
          break;
        }
        case "snoozer-ticket": await this.openTicket(event, args); break;
        case "snoozer-ticket-queue": await this.ticketQueue(event); break;
        case "snoozer-ticket-reply": await this.ticketReply(event, args); await this.api.send(event.channel_id, "✅ Ticket reply sent."); break;
        case "snoozer-ticket-close": await this.ticketClose(event, parseId(args)); await this.api.send(event.channel_id, "✅ Ticket closed."); break;
        case "snoozer-suggest": await this.submit(event, args, "suggestion"); break;
        case "snoozer-bug": await this.submit(event, args, "bug"); break;
        case "snoozer-poll": await this.poll(event, args); await this.api.send(event.channel_id, "✅ Community poll published."); break;
        case "snoozer-event": await this.createEvent(event, args); break;
        case "snoozer-warn":
        case "snoozer-timeout":
        case "snoozer-kick":
        case "snoozer-ban":
        case "snoozer-unban": await this.moderate(event, command, args); await this.api.send(event.channel_id, "✅ Moderation action recorded."); break;
        case "snoozer-case-history": await this.caseHistory(event, args); break;
        case "snoozer-appeal": await this.openAppeal(event, args); break;
        case "snoozer-appeals": await this.appeals(event); break;
        case "snoozer-appeal-review": await this.reviewAppeal(event, args); await this.api.send(event.channel_id, "✅ Appeal decision recorded."); break;
        case "snoozer-role": await this.toggleRole(event, args); break;
        case "snoozer-announce": {
          const actor=await this.requireStaff(event);
          if(!this.communityAnnouncementsEnabled)throw new Error("The shared announcement system is not enabled yet.");
          const [categoryRaw,titleRaw,detailsRaw,scheduledRaw]=split(args);
          const category=clean(categoryRaw,30).toLowerCase();
          const title=clean(titleRaw,180);
          const body=clean(detailsRaw,1600);
          if(!["updates","events","giveaways"].includes(category)||title.length<4||body.length<10)
            throw new Error("Usage: /snoozer-announce updates|events|giveaways | title | details | optional ISO-8601 time.");
          let scheduledAt=null;
          if(scheduledRaw){
            const time=Date.parse(scheduledRaw);
            if(!Number.isFinite(time)||time<Date.now()+60_000||time>Date.now()+90*24*60*60_000)
              throw new Error("Scheduled announcements must be at least one minute and no more than 90 days in the future.");
            scheduledAt=new Date(time).toISOString();
          }
          const id=await this.store.createCommunityAnnouncement({
            category,title,body,priority:"normal",source:"yapper",sourceActorId:actor,
            destinations:["website","discord","yapper"],scheduledAt,
          });
          if(!UUID.test(id??""))throw new Error("Supabase did not return a valid announcement reference.");
          await this.api.send(event.channel_id,(scheduledAt?"✅ Announcement scheduled":"✅ Announcement queued")+" for all selected destinations. Reference: "+id+".");
          break;
        }
        case "snoozer-changelog": await this.changelog(event, args); break;
        case "snoozer-roadmap": await this.publishRoadmap(); await this.api.send(event.channel_id, "✅ Current roadmap published."); break;
        case "snoozer-status": await this.publishStatus(); await this.api.send(event.channel_id, "✅ Status page link published."); break;
        default: await this.api.send(event.channel_id, "Unknown Snoozer command. Use /snoozer-help.");
      }
    } catch (error) {
      this.logger.error("[yapper-bot] command " + command + " failed:", error?.message ?? error);
      await this.post("bot_logs", "⚠️ Command /" + command + " failed for " + (event.author_id ?? "unknown member") + ": " + clean(error?.message ?? "The command failed.", 700));
      await this.api.send(event.channel_id, "⚠️ " + clean(error?.message ?? "The command failed.", 900));
    }
  }

  async onInteraction(event) {
    const [kind, action, id] = String(event?.custom_id ?? "").split(":");
    try {
      await this.api.callback(event, { type: "ack" });
      if (kind === "vote" && UUID.test(action ?? "") && ["up", "down", "yes", "no"].includes(id)) {
        const result = await this.store.voteSubmission(action, event.user_id, id);
        await this.api.callback(event, { type: "ephemeral", content: "Vote saved. " + result.up + " positive · " + result.down + " negative." });
        return;
      }
      if (event.custom_id === "ticket:start") {
        await this.api.callback(event, {
          type: "ephemeral",
          content: "🎫 **Open a private Snoozer ticket**\nRun this in the server:\n`/snoozer-ticket account | subject | details`\nCategories: account, billing, technical, bug, report or general. The bot will open a private DM ticket. Never include passwords, login codes or full payment details.",
        });
        return;
      }
      if (event.custom_id === "member:profile") {
        await this.api.callback(event, { type: "ephemeral", content: "👤 Manage your Snoozer profile at https://snoozer.uk/studio. Sign in to edit and publish your page." });
        return;
      }
      if (event.custom_id === "member:premium") {
        await this.api.callback(event, { type: "ephemeral", content: "💎 View Snoozer Premium plans and benefits: https://snoozer.uk/pricing" });
        return;
      }
      if (kind === "member" && action === "role" && ["updates", "events", "giveaways"].includes(id)) {
        const key = ({ updates: "notify_updates", events: "notify_events", giveaways: "notify_giveaways" })[id];
        const roleId = this.roleIds[key];
        if (!UUID.test(roleId ?? "") || !UUID.test(event.user_id ?? "")) throw new Error("That notification role is not configured.");
        const member = await this.api.getMember(this.serverId, event.user_id);
        const current = extractYapperMemberRoleIds(member);
        const enabled = current.has(String(roleId).toLowerCase());
        if (enabled) await this.api.removeRole(this.serverId, event.user_id, roleId);
        else await this.api.addRole(this.serverId, event.user_id, roleId);
        this.memberCache.delete(event.user_id);
        if(this.communityAnnouncementsEnabled){
          await this.store.setCommunityPreferenceFromProvider("yapper",event.user_id,id,!enabled).catch(error=>{
            this.logger.warn("[yapper-bot] could not persist community preference",error?.message??error);
          });
        }
        await this.api.callback(event, {
          type: "ephemeral",
          content: (enabled ? "🔕 " : "🔔 ") + id + " notifications " + (enabled ? "disabled." : "enabled."),
        });
        return;
      }
      if (event.custom_id === "member:roles") {
        await this.api.callback(event, {
          type: "ephemeral",
          content: "🎭 Toggle your optional notifications with /snoozer-role updates, /snoozer-role events or /snoozer-role giveaways. You can also use the three notification buttons in the Member Hub.",
        });
        return;
      }
      if (event.custom_id === "suggestion:open") {
        await this.api.callback(event, { type: "ephemeral", content: "💡 Submit an idea with /snoozer-suggest title | details. Explain the problem and the improvement you would like to see." });
        return;
      }
      if (event.custom_id === "bug:open") {
        await this.api.callback(event, { type: "ephemeral", content: "🐛 Report a reproducible issue with /snoozer-bug title | details. Include the steps, expected result and actual result. Do not include private information." });
        return;
      }
      if (event.custom_id === "poll:info") {
        await this.api.callback(event, { type: "ephemeral", content: "📊 Official polls are published in this channel. Use the options on each poll post to vote. Staff can create a poll with /snoozer-poll title | question." });
        return;
      }
      if (event.custom_id === "poll:create") {
        await this.requireStaff({ author_id: event.user_id });
        await this.api.callback(event, { type: "ephemeral", content: "Create a staff poll with /snoozer-poll title | question." });
        return;
      }
      if (event.custom_id === "event:info") {
        await this.api.callback(event, { type: "ephemeral", content: "📅 Upcoming events and their joining details are posted in #events. Check each event post for the date, time and instructions." });
        return;
      }
      if (event.custom_id === "giveaway:info") {
        await this.api.callback(event, { type: "ephemeral", content: "🎉 Official giveaways are announced in #giveaways. Each active giveaway post contains its own eligibility and entry instructions." });
        return;
      }
      if (kind === "admin") {
        const actor = await this.requireStaff({ author_id: event.user_id });
        if (action === "tickets") {
          const queue = await this.store.ticketQueue(this.serverId, 10);
          const content = Array.isArray(queue) && queue.length
            ? "🎫 **Open support queue**\n" + queue.map(item => "• " + clean(item.subject, 100) + " · " + clean(item.status, 30) + "\n" + item.id).join("\n").slice(0, 1_500)
            : "✅ There are no open support tickets.";
          await this.api.callback(event, { type: "ephemeral", content });
          return;
        }
        if (action === "appeals") {
          const queue = await this.store.appealQueue(10);
          const content = Array.isArray(queue) && queue.length
            ? "⚖️ **Pending appeals**\n" + queue.map(item => "• Case #" + clean(item.case_number, 20) + " · " + clean(item.appellant_id, 80) + "\n" + item.id).join("\n").slice(0, 1_500)
            : "✅ There are no pending appeals.";
          await this.api.callback(event, { type: "ephemeral", content });
          return;
        }
        if (action === "moderation") {
          await this.api.callback(event, { type: "ephemeral", content: "🛡️ Moderation commands: /snoozer-warn member-uuid | reason · /snoozer-timeout member-uuid | minutes | reason · /snoozer-kick member-uuid | reason · /snoozer-ban member-uuid | reason. Actions are restricted by role and recorded." });
          return;
        }
        if (action === "backup") {
          const admin = await this.requireAdmin({ author_id: actor });
          const backup = await this.createBackup(admin);
          await this.api.callback(event, { type: "ephemeral", content: "💾 Structure backup saved: " + backup.id + " · " + backup.channels + " channels · " + backup.categories + " categories · " + backup.roles + " roles." });
          return;
        }
        if (action === "refresh") {
          await this.requireAdmin({ author_id: actor });
          const result = await this.publishPermanentPanels();
          await this.api.callback(event, {
            type: "ephemeral",
            content: "🔄 Panels refreshed: " + (result.posted + result.updated) + "/" + result.total
              + (result.errors.length ? "\nErrors: " + result.errors.join("; ").slice(0, 900) : ""),
          });
          return;
        }
      }
      if (kind === "ticket" && UUID.test(id ?? "") && ["claim", "close"].includes(action)) {
        if (action === "close") await this.ticketClose({ author_id: event.user_id }, id);
        else {
          const actor = await this.requireStaff({ author_id: event.user_id });
          await this.store.ticketAction(id, actor, "claim");
          await this.post("ticket_queue", "🙋 Ticket " + id + " claimed by " + actor + ".");
        }
        await this.api.callback(event, { type: "ephemeral", content: "Ticket action completed." });
        return;
      }
      await this.api.callback(event, { type: "ephemeral", content: "This Snoozer interaction is no longer available." });
    } catch (error) {
      await this.post("bot_logs", "⚠️ Interaction " + clean(event?.custom_id, 100) + " failed for " + (event?.user_id ?? "unknown member") + ": " + clean(error?.message ?? error, 500));
      await this.api.callback(event, { type: "ephemeral", content: clean(error?.message ?? "The action failed.", 500) }).catch(() => {});
    }
  }

  async handleEvent(event) {
    if (!event || !event.id || !event.type) return;
    if (event.type === "message") await this.onMessage(event.data ?? {});
    else if (event.type === "member_join" && event.data?.server_id === this.serverId) await this.welcome(event.data);
    else if (event.type === "member_leave" && event.data?.server_id === this.serverId) await this.goodbye(event.data);
    else if (event.type === "interaction" && event.data?.server_id === this.serverId) await this.onInteraction(event.data);
    else if (event.type === "test") this.logger.info("[yapper-bot] Yapper test event received.");
  }
}
