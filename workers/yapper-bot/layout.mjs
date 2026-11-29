const role = (key, name) => ({ key, name });

export const YAPPER_ROLE_LAYOUT = [
  role("admin", "👑・Snoozer Admin"),
  role("senior_moderator", "🛡️・Senior Moderator"),
  role("moderator", "🛡️・Moderator"),
  role("community_manager", "💼・Community Manager"),
  role("support_manager", "🎧・Support Manager"),
  role("support_team", "🎧・Support Team"),
  role("ticket_support", "🎫・Ticket Support"),
  role("developer", "💻・Developer"),
  role("event_host", "🎙️・Event Host"),
  role("community_helper", "🤝・Community Helper"),
  role("premium", "💎・Premium"),
  role("creator", "✨・Creator"),
  role("member", "👤・Member"),
  role("bots", "🤖・Bots"),
  role("booster", "🚀・Server Booster"),
  role("notify_updates", "🔔・Snoozer Updates"),
  role("notify_events", "📅・Community Events"),
  role("notify_giveaways", "🎉・Giveaways"),
];

const readOnly = (key, name, topic) => ({ key, name, kind: "text", mode: "readonly", topic });
const chat = (key, name, topic) => ({ key, name, kind: "text", mode: "chat", topic });
const staff = (key, name, topic) => ({ key, name, kind: "text", mode: "staff", topic });
const internal = (key, name, topic) => ({ key, name, kind: "text", mode: "internal", topic });
const voice = (key, name, topic) => ({ key, name, kind: "voice", mode: "voice", topic });
const staffVoice = (key, name, topic) => ({ key, name, kind: "voice", mode: "staff", topic });

export const YAPPER_SERVER_LAYOUT = [
  { key: "start_here", name: "✦・𝗦𝗧𝗔𝗥𝗧 𝗛𝗘𝗥𝗘", channels: [
    readOnly("welcome", "👋・welcome", "Welcome to the official Snoozer community. New members receive a private-safe welcome here."),
    readOnly("rules", "📜・rules", "Read the Snoozer community rules before participating."),
    readOnly("announcements", "📢・announcements", "Official Snoozer announcements and important community notices."),
    readOnly("getting_started", "🧭・getting-started", "An interactive guide to Snoozer, the website and the community."),
    readOnly("member_hub", "🪪・member-hub", "Snoozer account guidance, profile, Premium, creator and self-service role information."),
    readOnly("faq", "❔・faq", "Common questions and official Snoozer resources."),
  ]},
  { key: "updates", name: "✦・𝗦𝗡𝗢𝗢𝗭𝗘𝗥 𝗨𝗣𝗗𝗔𝗧𝗘𝗦", channels: [
    readOnly("changelog", "📰・changelog", "Automated official Snoozer product release notes."),
    readOnly("service_status", "🟢・service-status", "Snoozer service health, incident and recovery announcements."),
    readOnly("roadmap", "🗺️・roadmap", "Snoozer product roadmap and planned improvements."),
    readOnly("maintenance_log", "🛠️・maintenance-log", "Planned maintenance windows and completion notices."),
    readOnly("goodbye", "👋・goodbye", "A short message when a member leaves the Snoozer community."),
  ]},
  { key: "community", name: "✦・𝗖𝗢𝗠𝗠𝗨𝗡𝗜𝗧𝗬", channels: [
    chat("general", "💬・general", "Main Snoozer community discussion. Keep conversations constructive."),
    chat("introductions", "🙋・introductions", "Introduce yourself and tell the community what you are building."),
    chat("creator_showcase", "🎨・creator-showcase", "Share your Snoozer profile, projects and creative work."),
    chat("off_topic", "💤・off-topic", "Friendly conversation outside the main Snoozer topics."),
    readOnly("server_boosts", "🚀・server-boosts", "Thank-you messages and community milestones. Yapper does not currently provide boost events to bots."),
    readOnly("polls_votes", "📊・polls-and-votes", "Community polls and published voting panels."),
    chat("suggestions", "💡・suggestions", "Submit and vote on Snoozer feature suggestions."),
    readOnly("giveaways", "🎉・giveaways", "Official community giveaways and winner announcements."),
    readOnly("events", "📅・events", "Community events, scheduled activities and reminders."),
    voice("community_lounge", "🔊・community-lounge", "Open voice room for community conversation."),
    voice("creator_hangout", "🎙️・creator-hangout", "Voice room for creators and profile feedback."),
    voice("community_stage", "🎤・community-stage", "Community talks, presentations and hosted events."),
  ]},
  { key: "support", name: "✦・𝗦𝗨𝗣𝗣𝗢𝗥𝗧 𝗗𝗘𝗦𝗞", channels: [
    chat("ticket_panel", "🎫・open-a-ticket", "Use /snoozer-ticket category | subject | details to open a private DM support ticket. Do not post passwords or payment details."),
    chat("bug_reports", "🐛・bug-reports", "Report reproducible bugs without sharing private account information."),
    readOnly("help_centre", "📚・help-centre", "Official Help Centre guidance and links for account or billing support."),
    readOnly("support_updates", "🔔・support-updates", "Non-sensitive support announcements and known issue updates."),
  ]},
  { key: "tickets", name: "🔒・𝗧𝗜𝗖𝗞𝗘𝗧𝗦", visibility: "private", channels: [] },
  { key: "team_hq", name: "✦・𝗧𝗘𝗔𝗠 𝗛𝗤", visibility: "staff", channels: [
    staff("staff_chat", "💬・staff-chat", "Private staff coordination."),
    staff("ticket_queue", "🎫・ticket-queue", "Private support ticket queue and assignment controls."),
    staff("moderation_log", "🛡️・moderation-log", "Recorded Yapper moderation actions and case events."),
    staff("appeals_queue", "⚖️・appeals-queue", "Member appeals awaiting staff decisions."),
    staff("staff_notes", "📝・staff-notes", "Restricted internal notes. Never store credentials or payment card details."),
    staff("security_alerts", "🚨・security-alerts", "Anti-abuse, dangerous administrator-action and worker alerts."),
    staff("bot_control", "⚙️・bot-control", "Interactive Snoozer bot administration guidance."),
    staffVoice("staff_room", "🔒・staff-room", "Private staff voice room."),
  ]},
  { key: "internal", name: "✦・𝗜𝗡𝗧𝗘𝗥𝗡𝗔𝗟", visibility: "internal", channels: [
    internal("setup_state", "snoozer-setup-state", "Internal setup state and integration health. Do not remove."),
    staff("bot_logs", "📡・bot-logs", "Internal bot diagnostics and structured events."),
    staff("creator_verification", "✨・creator-verification", "Private Creator verification submissions."),
    staff("health_monitor", "💓・health-monitor", "Gateway, worker, queue and dependency health."),
    staff("backup_registry", "🗄️・backup-registry", "Server configuration backup records."),
    staff("automation_queue", "📋・automation-queue", "Scheduled jobs and automation failures."),
  ]},
  { key: "voice_rooms", name: "✦・𝗩𝗢𝗜𝗖𝗘 𝗥𝗢𝗢𝗠𝗦", channels: [
    staffVoice("staff_voice", "🔒・staff-voice", "Private voice room for authorised staff."),
  ]},
];

export const YAPPER_BOT_ROLE_NAME = "Snoozer Bot";
export const YAPPER_STAFF_ROLE_KEYS = ["admin", "senior_moderator", "moderator", "community_manager", "support_manager", "support_team", "ticket_support", "developer"];
export const YAPPER_ADMIN_ROLE_KEYS = ["admin"];
export const YAPPER_MINIMUM_ROLE_KEYS = ["admin", "moderator", "support_team", "member", "premium", "creator"];

export function normaliseRoleName(value) {
  return String(value ?? "")
    .normalize("NFKC")
    .split("・").at(-1)
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim().toLowerCase();
}

export function mapYapperRoles(roles) {
  const byName = new Map((Array.isArray(roles) ? roles : []).map(item => [normaliseRoleName(item?.name), item]));
  const roleIds = {};
  const missing = [];
  for (const definition of YAPPER_ROLE_LAYOUT) {
    const target = byName.get(normaliseRoleName(definition.name))
      ?? byName.get(normaliseRoleName(definition.name.split("・").at(-1)));
    if (target?.id) roleIds[definition.key] = target.id;
    else missing.push(definition.name);
  }
  const botRole = byName.get(normaliseRoleName(YAPPER_BOT_ROLE_NAME));
  if (botRole?.id) roleIds.bot = botRole.id;
  else missing.push(YAPPER_BOT_ROLE_NAME);
  return { roleIds, missing };
}

export function channelPrivacy(definition, roleIds, botRoleIds = []) {
  const staffRoles = [...new Set([
    ...YAPPER_STAFF_ROLE_KEYS.map(key => roleIds[key]).filter(Boolean),
    ...botRoleIds,
  ])];
  const internalRoles = [...new Set([
    roleIds.admin, roleIds.developer, roleIds.community_manager,
    roleIds.support_manager, ...botRoleIds,
  ].filter(Boolean))];
  const privateRoles = definition.mode === "internal" ? internalRoles
    : definition.mode === "staff" ? staffRoles : [];
  const readOnly = definition.mode === "readonly" || definition.mode === "staff" || definition.mode === "internal";
  const postRoles = definition.mode === "staff" || definition.mode === "internal" ? privateRoles : definition.mode === "readonly" ? staffRoles : [];
  return {
    private: privateRoles.length > 0,
    role_ids: privateRoles,
    read_only: readOnly,
    post_role_ids: postRoles,
    slowmode: definition.key === "general" ? 5 : definition.key === "suggestions" ? 30 : 0,
  };
}
