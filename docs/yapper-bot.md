# Snoozer Yapper community bot

The Snoozer Yapper community bot is a separate server integration that runs beside the Discord worker as a child process of the snoozer-uk-production Render Node service. It uses the official Yapper bot API, server-only credentials and the private Supabase project. Yapper Login is a separate website OAuth integration; its client credentials are not used by this bot.

- **Invite:** https://yapin.gg/invite/SNZR
- **Official API reference:** https://www.yapper.website/developers
- **Worker:** `workers/yapper-bot/worker.mjs`
- **Bot configuration:** `YAPPER_BOT_ENABLED`, `YAPPER_BOT_TOKEN`, `YAPPER_SERVER_ID`, optional `YAPPER_OWNER_ID`
- **Separate website login:** `YAPPER_OAUTH_CLIENT_ID`, `YAPPER_OAUTH_CLIENT_SECRET`, optional `YAPPER_OAUTH_REDIRECT_URI`
- **Database:** private `snoozer.yapper_bot_*` tables and service-role-only RPCs.

Yapper Login OAuth exists separately at `/auth/yapper/callback` and is documented in [Supabase setup](setup-supabase.md). It uses Authorization Code + PKCE, requests the identify scope and keeps credentials server-side. The community bot does not use the OAuth client ID/secret; it uses its own bot token.

## Hosting and startup

The Yapper worker is a child process of `scripts/start.mjs`, alongside the Discord worker. It starts after the website health check passes and stops with the web process. It does not create another Render service or a paid hosting resource. The worker has separate error handling: a missing token or Yapper outage does not take down the website or Discord bot.

The Yapper feature flag defaults to `false`. The current Render free service's existing sleep, restart and availability behaviour applies to both workers; this does not promise continuous uptime.

## Manual setup — required before the bot can build the server

### 1. Rotate the bot token

A previous setup record says an earlier bot token was disclosed. Do not assume that the affected token was rotated unless the Yapper Developer dashboard confirms it. If there is any uncertainty, issue a new token in **Settings → Developer → your bot → New token**, update the Render secret, verify the worker, then revoke the old token. Never paste tokens into chat, source code, GitHub, a document or a browser variable.

### 2. Create the roles in Yapper

The Yapper bot API can read and assign existing roles but cannot create roles or configure server role permissions. Create these roles in the Yapper server first. The name after the separator is what the bot maps; retaining the supplied names and emoji makes the layout consistent.

| Role | Purpose |
| --- | --- |
| 👑・Snoozer Admin | Server ownership and bot administration |
| 🛡️・Senior Moderator | Senior moderation and bans |
| 🛡️・Moderator | Member moderation |
| 💼・Community Manager | Community operations |
| 🎧・Support Manager | Support oversight |
| 🎧・Support Team | Support queue access |
| 🎫・Ticket Support | Ticket handling |
| 💻・Developer | Technical and internal access |
| 🎙️・Event Host | Community event management |
| 🤝・Community Helper | Member guidance |
| 💎・Premium | Manual Premium community role |
| ✨・Creator | Manual Creator community role |
| 👤・Member | Default member role |
| 🤖・Bots | Other trusted bots |
| 🚀・Server Booster | Manual recognition role |
| 🔔・Snoozer Updates | Optional release notifications |
| 📅・Community Events | Optional event notifications |
| 🎉・Giveaways | Optional giveaway notifications |

Create one additional role named **Snoozer Bot**. Assign that role to the Yapper bot account. Give that role the permissions needed for the features you enable:

- Manage channels and categories.
- Manage roles (place the bot role above the Member and notification roles so it can assign them).
- Manage messages, including posting and editing its own bot messages.
- Kick members, ban members and timeout members.
- View and send messages in the Snoozer public channels and the private staff channels.
- Use message buttons/interactions.

Do not grant the bot more server-wide authority than you are comfortable with. The bot's moderator commands also check the corresponding Snoozer staff roles. Yapper role creation and server-level permission editing remain manual.

The bot checks that all 18 community roles exist and that the Snoozer Bot role is assigned before it creates or changes the channel layout. If a role is missing, it reports the names and stops.

### 3. Add the bot to the server

Use Yapper **Settings → Developer → Add to server** (or the server's bot management screen). Add it to the Snoozer Yapper server and assign the **Snoozer Bot** role.

Copy the Yapper server UUID with Developer Mode enabled: right-click the server and select **Copy ID**.

### 4. Set the existing Render service variables

Open the existing `snoozer-uk-production` Render web service (its generated hostname still contains `snoozer-uk-staging`). Add these values in **Environment**:

| Variable | Value |
| --- | --- |
| `YAPPER_BOT_ENABLED` | `true` |
| `YAPPER_BOT_TOKEN` | The newly rotated token (secret) |
| `YAPPER_SERVER_ID` | The Yapper server UUID |
| `YAPPER_OWNER_ID` | The UUID of the Snoozer Yapper server owner; this account bypasses staff/admin role checks |

Set `YAPPER_OWNER_ID` to the owner's Yapper account UUID. The configured owner is recognised as both staff and administrator by the bot, even when the account has not been assigned the matching Yapper roles. Other members still require their mapped roles.

The worker also uses the existing `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` already configured for Snoozer. If either is missing from the service, add the same server-only Supabase settings used by the rest of the application. Never expose the service-role key to the browser.

The Render service restarts/redeploys after its environment is saved. The Yapper bot then registers its commands and begins polling events. It does not build the server until you invoke setup.

### 5. Build the server

As a member with the **Snoozer Admin** role, run:

- `/snoozer-setup` — save a Supabase backup of the current structure, reset the channel list, create/reconcile the eight Snoozer categories and 42 channels, apply role-based visibility and read-only rules, save the resource map, then publish the welcome message and all permanent channel panels.
- `/snoozer-panels` — publish or refresh the 12 permanent channel panels without rebuilding or deleting any channels. Existing bot-owned panels are updated in place, so rerunning it does not create duplicates.
- `/snoozer-rebuild` — non-destructively re-run the reconciliation. Existing matching Snoozer channels are repaired; channels outside the Snoozer layout are preserved.
- `/snoozer-backup` — manually snapshot the current role/category/channel structure.
- `/snoozer-restore` — reapply the code-managed Snoozer layout after an accidental edit. It does not restore deleted messages, role definitions or undocumented per-user permission overwrites; Yapper does not expose those as bot API operations.

Run setup only after the roles and bot permissions have been created. **Important: `/snoozer-setup` is destructive.** It first backs up the channel/category/role inventory to Supabase, checks that the command's own channel is present in Yapper's server channel list, then deletes every other server channel (text and voice) before rebuilding. The command channel is retained so the bot can report the result. Existing categories and roles are not deleted. If the command channel cannot be verified in the server inventory, setup stops before deleting anything.

The backup is a structure inventory only. It does not preserve messages, attachments or channel history, so deleted-channel content cannot be recovered. Use `/snoozer-rebuild` instead when you want a non-destructive repair that leaves unrelated channels in place.

If Yapper temporarily blocks channel deletion with its destructive-action pause (HTTP 400), setup stops immediately and reports how many channels were removed before the pause. It does not retry blocked deletes or continue building the layout. Wait until Yapper lifts the pause before rerunning `/snoozer-setup`; use `/snoozer-rebuild` in the meantime to repair/create the Snoozer layout without deleting remaining channels.

## Permanent community panels

The setup publishes 12 idempotent embed panels matching the Discord community panel set: Getting Started, Member Hub, Community Rules, FAQ, Service Status, Support Desk, Staff Controls, Community Events, Giveaways, Suggestions, Bug Reports, and Polls. Each panel is posted in its matching channel and includes supported Yapper button rows and links. The bot identifies its own panels with a unique footer marker and edits an existing one rather than duplicating it. Use `/snoozer-panels` at any time to publish or refresh the set without rerunning setup.

Yapper does not expose Discord-style modals or select menus in its documented bot API, so actions that used those forms in Discord use short button responses and the Yapper slash-command syntax instead. Notification-role buttons toggle the corresponding Yapper roles directly.

On every worker startup, the bot refreshes all registered permanent panels idempotently. Existing bot-owned panel messages are edited in place, so link and copy changes reach Yapper without a manual command or duplicate posts. The administrator-only `/snoozer-panels` command remains available for an immediate manual refresh.

The publisher treats a successful Yapper message POST as a successful send even if the API omits the message ID from its response. It accepts nested message-ID response shapes where available, preventing the false “0/12” result after messages have actually been posted. Release changelog entries contain the release title and summary only; they do not expose GitHub repository or commit links.

The roadmap is published automatically when the Yapper worker starts and refreshed on its 15-minute health heartbeat. It is edited in place using a persisted message ID rather than posting a duplicate on every refresh. Worker startup, health heartbeats, polling failures/recovery and member welcome events are routed to the private **bot-logs** and **health-monitor** channels.

## Server layout

The bot creates the categories in this order and then creates their channels within each category.

| Category | Channels |
| --- | --- |
| START HERE | welcome, rules, announcements, getting-started, member-hub, faq |
| SNOOZER UPDATES | changelog, service-status, roadmap, maintenance-log, goodbye |
| COMMUNITY | general, introductions, creator-showcase, off-topic, server-boosts, polls-and-votes, suggestions, giveaways, events, community-lounge, creator-hangout, community-stage |
| SUPPORT DESK | open-a-ticket, bug-reports, help-centre, support-updates |
| TICKETS | Empty category reserved for the support system; individual ticket channels are not created |
| TEAM HQ | staff-chat, ticket-queue, moderation-log, appeals-queue, staff-notes, security-alerts, bot-control, staff-room |
| INTERNAL | snoozer-setup-state, bot-logs, creator-verification, health-monitor, backup-registry, automation-queue |
| VOICE ROOMS | staff-voice |

Total: **8 categories, 42 channels and 18 mapped community roles**, plus the dedicated Snoozer Bot role.

Staff and internal text/voice channels are private and role-filtered. Yapper applies privacy at the channel level, not the category level, so category headings may remain visible depending on the client. Public announcement channels are readable by members but only Snoozer staff and the bot can post. General chat is public with a short slow mode. Voice rooms are created, with the staff voice room role-filtered.

## Bot commands

Yapper registers these commands when the worker starts. Registration uses an idempotent `PUT` with bounded retries for transient 5xx gateway failures, so a brief provider error does not immediately abandon worker startup.

| Command | What it does |
| --- | --- |
| `/snoozer-help` | Command help |
| `/snoozer-panels` | Publish or refresh the 12 permanent panels (Admin) |
| `/snoozer-setup` | Back up, delete all channels except the command channel, then build the layout (Admin) |
| `/snoozer-rebuild` | Non-destructive repair/reconcile (Admin) |
| `/snoozer-backup` | Save a server structure backup (Admin) |
| `/snoozer-restore` | Reapply the managed layout (Admin) |
| `/snoozer-ticket category | subject | details` | Open private DM support (details up to 1,500 characters) |
| `/snoozer-ticket-queue` | View open tickets (staff) |
| `/snoozer-ticket-reply ticket-uuid | message` | Reply to requester by DM (staff) |
| `/snoozer-ticket-close ticket-uuid` | Close a ticket (staff) |
| `/snoozer-suggest title | details` | Submit a suggestion with voting buttons |
| `/snoozer-bug title | details` | Submit a bug report |
| `/snoozer-poll title | question` | Publish a Yes/No poll (staff) |
| `/snoozer-event title | 2026-12-05T18:00:00Z | details` | Publish a dated event (Event Host, Community Manager or Admin) |
| `/snoozer-warn member-uuid | reason` | Record a warning (moderator) |
| `/snoozer-timeout member-uuid | minutes | reason` | Timeout (moderator) |
| `/snoozer-kick member-uuid | reason` | Kick (moderator) |
| `/snoozer-ban member-uuid | reason` | Ban (senior moderator) |
| `/snoozer-unban member-uuid` | Unban (senior moderator) |
| `/snoozer-case-history member-uuid` | Moderation case history (staff) |
| `/snoozer-appeal case-uuid | reason` | Submit a moderation appeal |
| `/snoozer-appeals` | Pending appeal queue (staff) |
| `/snoozer-appeal-review appeal-uuid | accepted or rejected | response` | Decide an appeal (staff) |
| `/snoozer-role updates|events|giveaways` | Toggle optional notification roles |
| `/snoozer-changelog title | details` | Publish a release note (staff) |
| `/snoozer-roadmap` | Publish the current incomplete product roadmap |
| `/snoozer-status` | Publish the Snoozer status-page link |

Use Yapper Developer Mode to copy member UUIDs for moderation and case history. The bot checks role membership for staff/moderation commands; server-level Yapper permissions are a separate manual setting.

## Automated behaviour

- New members receive the Member role when possible and get a welcome message. Departures are posted in the goodbye channel.
- Suggestions and bug reports are stored in Supabase and posted to the matching channel with vote buttons. Votes are unique per member and persist across worker restarts.
- Event Hosts, Community Managers and Admins can publish future-dated events to the events channel; each event is stored in Supabase.
- Support requests are stored in Supabase. The requester and staff communicate by bot DM; the staff queue has claim/close buttons. Only one active ticket per member is allowed.
- Moderation actions are recorded as cases. Members can appeal a recorded case; staff review decisions are stored and DM'd to the appellant.
- On later Render deployments, the worker posts a changelog entry for the new commit once the Yapper layout has been set up.
- When Snoozer's Supabase maintenance switch changes, a database trigger queues a maintenance notice for Yapper. The worker claims, posts and marks the notice, retrying failures.
- `/snoozer-roadmap` reads the public `docs/roadmap.json`. `/snoozer-status` posts the public status-page link.

## Yapper API differences and limits

This integration intentionally adapts to Yapper rather than pretending it is Discord:

- **Role creation and role permission configuration are not exposed through the Yapper bot API.** Create the roles and assign the bot permissions manually as above.
- **Private ticket channels with individual member overwrites are not exposed.** Support is handled through requester DMs and a private staff queue.
- **Voice channels can be created, but the documented bot event stream does not provide voice-state join/leave events.**
- **Server boost events are not in the documented bot event stream.** The Server Booster role is manual; the server-boosts channel is for announcements/milestones.
- The API does not provide a full rollback of message history or role configuration. The bot's backups cover the channel/category/role inventory and setup recovery, not messages or all permission metadata.
- Yapper documents a 2,000-character message limit, 30 messages per minute per bot and a one-day event retention window. The worker uses long polling and persists the event cursor and handled-event receipts in Supabase to prevent replayed events after restarts.
- Yapper supports message embeds, button rows and button interaction callbacks. The Yapper panels use those supported controls; Discord-only modal/select-menu workflows are replaced with command instructions or direct role-toggle buttons.

These API limitations are why the Yapper setup is not a byte-for-byte Discord clone. Private category-level permissions are not exposed by Yapper, so the staff/internal channels themselves are role-filtered even if their category headings remain visible. The category/channel structure and supported community workflows are implemented; unsupported Yapper features are explicitly left manual or adapted.


## Cross-platform community announcements

The Yapper community bot consumes the same canonical announcement and delivery records as the website and Discord. See [Community notifications](community-notifications.md) for the shared model, access rules, delivery lifecycle and rollout procedure.

The optional central delivery feature requires these Render flags:

- `COMMUNITY_ANNOUNCEMENTS_ENABLED=true`
- `YAPPER_COMMUNITY_ANNOUNCEMENTS_ENABLED=true`

These flags do not start the Yapper worker. Keep `YAPPER_BOT_ENABLED=true`, the existing server UUID, bot token, Supabase URL/service-role secret, manually-created roles and Yapper resource registry configured independently. Yapper Login OAuth credentials remain separate from the community bot token.

When enabled:

- `/snoozer-announce updates|events|giveaways | title | details | optional ISO-8601 time` creates one canonical announcement and queues the configured destinations.
- `/snoozer-changelog` and `/snoozer-event` create shared announcement records rather than direct duplicate broadcasts.
- Deployment release announcements use the stable Render commit SHA as an event key so Discord and Yapper create one canonical record even if both workers start.
- Yapper posts ordinary channel messages with a stable announcement marker and stores its provider message reference when returned.
- The integration deliberately does not assume undocumented role-mention syntax or use bulk DMs. Existing `notify_updates`, `notify_events` and `notify_giveaways` roles remain available and continue to be synchronised for linked Snoozer accounts.
- Existing linked role memberships are imported in small batches before website provider controls become editable. Only an explicit member preference change queues role reconciliation.

The legacy Yapper maintenance queue continues to drain pre-rollout records. New maintenance transitions are created by one canonical Supabase trigger and no longer enqueue separate Discord and Yapper maintenance announcements. Retain the legacy table and records through rollout and rollback.
