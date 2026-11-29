import {
  YAPPER_SERVER_LAYOUT, YAPPER_ROLE_LAYOUT, YAPPER_BOT_ROLE_NAME, YAPPER_STAFF_ROLE_KEYS,
  mapYapperRoles, channelPrivacy,
} from "./layout.mjs";

export const YAPPER_COMMANDS = [
  ["snoozer-setup", "Back up the server, delete every channel except this command channel, then rebuild Snoozer."],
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
  ["snoozer-changelog", "Publish an official Snoozer changelog entry (staff only)."],
  ["snoozer-roadmap", "Publish the current public Snoozer roadmap."],
  ["snoozer-status", "Publish the Snoozer status page link."],
].map(([name, description]) => ({ name, description }));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const clean = (value, max = 1800) => String(value ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ").trim().slice(0, max);
const parseId = value => String(value ?? "").match(/[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/i)?.[0] ?? null;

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
  "/snoozer-roadmap and /snoozer-status — official Snoozer links.",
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
    await this.publishReleaseIfChanged();
    this.logger.info("[yapper-bot] online as " + clean(me.username ?? me.display_name, 80) + ".");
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
    const result = {
      backupId: backup.id, categoryCount: YAPPER_SERVER_LAYOUT.length,
      channelCount: YAPPER_SERVER_LAYOUT.reduce((sum, item) => sum + item.channels.length, 0),
      roleCount: YAPPER_ROLE_LAYOUT.length, created, deletedChannelCount,
    };
    await this.publishWelcomePanel();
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
    if (!commit || !/^[0-9a-f]{7,40}$/i.test(commit)) return;
    if (!previous) {
      this.stateConfig = { ...(this.stateConfig ?? {}), last_release_commit: commit };
      await this.store.setState(this.serverId, this.botUserId, this.eventCursor ?? "0", this.stateConfig);
      return;
    }
    if (previous === commit || !this.channel("changelog")) return;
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
    await this.post("changelog", "🚀 **" + title + "**\n" + description + "\n\nCommit: https://github.com/" + repo + "/commit/" + commit);
    this.stateConfig = { ...(this.stateConfig ?? {}), last_release_commit: commit };
    await this.store.setState(this.serverId, this.botUserId, this.eventCursor ?? "0", this.stateConfig);
  }

  async flushAnnouncements() {
    if (!this.channel("maintenance_log")) return 0;
    const queue = await this.store.claimAnnouncements(this.serverId, 5);
    let delivered = 0;
    for (const item of Array.isArray(queue) ? queue : []) {
      try {
        const channelId = this.channel(item.channel_key);
        if (!channelId) throw new Error("The destination channel has not been configured yet.");
        await this.api.send(channelId, "🔔 **" + clean(item.title, 150) + "**\n" + clean(item.body, 1800));
        await this.store.finishAnnouncement(item.id, true);
        delivered += 1;
      } catch (error) {
        await this.store.finishAnnouncement(item.id, false, clean(error?.message ?? "Delivery failed.", 900)).catch(() => {});
        this.logger.error("[yapper-bot] announcement delivery failed:", error?.message ?? error);
      }
    }
    return delivered;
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
    catch (error) { this.logger.warn("[yapper-bot] default Member role assignment failed: " + error.message); }
    await this.post("welcome", "Welcome **" + clean(event.username, 80) + "** to Snoozer! 👋 Read #rules, visit #getting-started and #member-hub, then introduce yourself in #introductions. Need help? Use /snoozer-ticket for a private DM support ticket.");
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
    await this.post("events", "📅 **" + title + "**\nWhen: " + scheduledAt.toISOString() + "\nHosted by: " + actor + "\n\n" + details);
    await this.api.send(event.channel_id, "✅ Event published and recorded as " + record.id + ".");
  }

  async publishRoadmap() {
    const url = this.config.roadmapUrl ?? "https://raw.githubusercontent.com/Truwty/snoozer-uk/main/docs/roadmap.json";
    const response = await this.fetcher(url, { signal: AbortSignal.timeout(8_000), cache: "no-store" });
    if (!response.ok) throw new Error("Snoozer roadmap fetch failed with HTTP " + response.status + ".");
    const roadmap = await response.json();
    const entries = Array.isArray(roadmap?.features) ? roadmap.features : Array.isArray(roadmap?.items) ? roadmap.items : [];
    const current = entries.filter(item => ["planned", "in_progress", "in-progress", "approved"].includes(String(item.status ?? "").toLowerCase())).slice(0, 12);
    const text = current.length
      ? current.map((item, index) => (index + 1) + ". **" + clean(item.title ?? item.name, 100) + "** — " + clean(item.status, 30)).join("\n")
      : "The current roadmap is maintained on the Snoozer project repository.";
    await this.post("roadmap", "🗺️ **Snoozer roadmap**\n" + text + "\n\nFull roadmap: https://github.com/Truwty/snoozer-uk/blob/main/docs/roadmap.json");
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
    await this.post("changelog", "📰 **Snoozer update — " + title + "**\n" + body + "\n\nPublished by " + actor + ".");
  }
  async toggleRole(event, args) {
    const key = clean(args, 30).toLowerCase();
    const mapping = { updates: "notify_updates", events: "notify_events", giveaways: "notify_giveaways" };
    const role = mapping[key];
    if (!role || !this.roleIds[role]) throw new Error("Choose one: updates, events or giveaways.");
    const user = event.author_id;
    const member = await this.member(user);
    if ((member.roles ?? []).includes(this.roleIds[role])) {
      await this.api.removeRole(this.serverId, user, this.roleIds[role]);
      await this.api.send(event.channel_id, "🔕 " + key + " notifications disabled.");
    } else {
      await this.api.addRole(this.serverId, user, this.roleIds[role]);
      await this.api.send(event.channel_id, "🔔 " + key + " notifications enabled.");
    }
    this.memberCache.delete(user);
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
        case "snoozer-setup": {
          const actor = await this.requireAdmin(event);
          const result = await this.setup(actor, { preserveChannelId: event.channel_id });
          await this.api.send(event.channel_id,
            "✅ Snoozer server reset and setup completed.\nPreserved command channel: " + event.channel_id
            + "\nOther channels deleted: " + result.deletedChannelCount
            + "\nCategories: " + result.categoryCount + "\nSnoozer channels: " + result.channelCount
            + "\nMapped roles: " + result.roleCount + "\nBackup: " + result.backupId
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
        case "snoozer-changelog": await this.changelog(event, args); await this.api.send(event.channel_id, "✅ Changelog entry published."); break;
        case "snoozer-roadmap": await this.publishRoadmap(); await this.api.send(event.channel_id, "✅ Current roadmap published."); break;
        case "snoozer-status": await this.publishStatus(); await this.api.send(event.channel_id, "✅ Status page link published."); break;
        default: await this.api.send(event.channel_id, "Unknown Snoozer command. Use /snoozer-help.");
      }
    } catch (error) {
      this.logger.error("[yapper-bot] command " + command + " failed:", error?.message ?? error);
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
