# Snoozer feature ledger

**Reviewed:** 4 December 2026  
**Purpose:** An implementation and product map, not a release promise or proof that every provider-dependent setting is enabled.

## How to read this ledger

- **In source:** current routes, components, workers, actions or database functions exist in main.
- **Automated coverage:** tests exercise at least part of the behaviour. Check the current CI run and job details.
- **Hosted:** a connected provider/database/service has been checked. This does not necessarily prove every user journey.
- **Operator-confirmed:** a business or payment outcome has been explicitly confirmed by the owner.

One state does not imply another. Environment secrets, Auth dashboard settings and third-party permissions are not fully readable through the repository.

## Current product areas

| Area | Current capability | Primary reference |
| --- | --- | --- |
| Account and identity | Email/password, Google and Discord identity flows, Yapper Login OAuth, verified sessions, account switching, optional TOTP MFA, recovery codes and device-session management | account-security-and-rewards.md; setup-supabase.md |
| Public profiles | Immutable publications, canonical usernames, aliases, profile metadata, custom domains and public profile rendering | compact-public-bio.md; custom-domains.md |
| Studio | Profile editing, appearance, links, blocks, sections, history, 144 built-in template designs across 36 compositions, Advanced Profile Designer with six new avatar frames, five new entrance animations, nine visual treatments and six effect presets, twelve interactive widgets, including Events & Schedule, Project Progress, Milestone Timeline and Team & Credits, five Widget Canvas presets and per-widget layout controls, media, scheduled publications, per-profile cosmetic equipment and profile settings | profile-blocks.md; studio-sections.md; profile-designer.md; profile-templates.md; profile-cosmetics.md; profile-widgets.md |
| Media | Private avatar/image/audio/video storage, validated uploads, published references, exports and queued deletion cleanup | avatar-cleanup.md |
| Discovery | Creator directory, category/search filters, curated collections and opt-in related creators; directory listing defaults off | profile-discovery.md |
| Analytics | Aggregate profile views and link clicks, date-bounded period comparisons, event-based clicks-per-100-views, daily trends, historical link/campaign performance, coarse source/device reporting, optional country reporting, deterministic sample-gated insights and private CSV exports | analytics.md |
| Views leaderboard | Public All Time and Monthly rankings for up to 50 eligible published profiles, including zero-view rows; it counts eligible events, not unique visitors | views-leaderboard.md |
| Achievements and cosmetics | Replacement achievement catalogue, public marks, Studio progress/collection, audited Owner award controls and account notices; six current cosmetic collectibles have verified LIVE GBP Price/Product mappings, Studio search/filter/sort, and per-profile equip/unequip; additional product families remain unpriced/unlisted | account-security-and-rewards.md; profile-cosmetics.md |
| Billing | Snoozer-owned Plus, Pro and Studio recurring subscriptions through Stripe; gift links and separate sandbox workflows | billing-operations.md; premium-live-launch.md |
| Owner and trust | Owner AAL2 controls, users/profiles, moderation, reports, appeals, restrictions, audit, billing diagnostics, privacy workflows and the Owner Control Centre 4.0 workspaces, including per-Owner dashboard customisation | owner-administration-acceptance.md; owner-auth-bans-and-appeals.md; owner-control-centre-4.md |
| Owner feature management | Private feature registry, AAL2-gated audited changes and deterministic per-account rollout evaluation; flags remain inert until a feature module consumes the evaluator | owner-control-centre-4.md |
| Owner automations | Scheduled daily/weekly internal Owner reminders with PostgreSQL cron, idempotent run records and per-Owner notifications; no arbitrary code or privileged external actions | owner-control-centre-4.md |
| Financial reporting | Read-only live subscription/invoice reporting plus database-verified per-item cosmetic sales, kept separate from subscription MRR; the CSV export includes cosmetic gross/active/refund/dispute/fraud counts without buyer identifiers | owner-control-centre-4.md; billing-operations.md; profile-cosmetics.md |
| Infrastructure overview | Owner-protected application health and optional read-only Render API service/deployment metadata; requires a scoped RENDER_API_KEY | owner-control-centre-4.md |
| Privacy | Account snapshots, profile/media/billing exports and evidence-based privacy fulfilment; these are not all a universal statutory export | owner20-privacy-fulfilment.md |
| Discord | Optional Discord Presence, separate community bot/server setup and staff workflows; central cross-platform announcement delivery with independently tracked provider receipts and opt-in notification roles | discord-presence.md; community-notifications.md |
| Community notifications | Owner announcement centre, member community feed/preferences, shared website/Discord/Yapper queues, scheduled delivery and preference reconciliation; provider delivery remains subject to worker configuration and live service checks | community-notifications.md; discord-presence.md; yapper-bot.md |
| Yapper | Separate Yapper community bot and Yapper Login OAuth integration; these use different credentials and flows | yapper-bot.md; setup-supabase.md |
| Seasonal Worlds 3.0 | PR #210 merged to main; Render live. Nine production migrations applied; 36 unlisted seasonal cosmetics; London-time calendar/themes; public archive; verified rewards; free-entry giveaways; restricted one-time cosmetic-promotion mechanics; AAL2 Owner controls; Discord/Yapper announcement workflow; six Metricool Threads drafts and six original 1080×1350 social artwork exports. Instagram/TikTok attachment and YouTube video remain outstanding. | seasonal-worlds-3.md; profile-cosmetics.md; community-notifications.md |
| Status | Status 2.0 schema and Owner controls in this repository; separate frontend/service in Truwty/snoozer-status | deploy-render.md |
| Help and legal | First-party Help, Terms, Privacy, legal and reporting routes | README.md |

## Current paid-product boundary

- The platform's paid plans are Snoozer Plus, Pro and Studio.
- The creator marketplace, creator seller onboarding, creator product Checkout, creator memberships and Stripe Connect are retired.
- Spotify OAuth/API access and Now Playing integration are not implemented. Use official Spotify embeds only.
- Cosmetic achievements are distinct from earned/official achievements and must not be represented as purchasable unless an approved live catalogue item is currently listed.

## Deliberately unsupported

- Arbitrary user-provided HTML, CSS or JavaScript in profile content.
- Verified person-level uniqueness for polls, reactions or public profile traffic.
- Cross-profile visitor identity, fingerprinting or claims that profile views are unique people.
- Server-side scraping or unsupported Spotify API workarounds.
- Claims that Discord or another provider has endorsed Snoozer.
- Provider availability guarantees or an uptime SLA based only on the current Free Render services.

## Updating this ledger

When a capability changes, update its focused guide, source/tests and this ledger. Record the exact commit and CI jobs in [PROGRESS.md](PROGRESS.md); say whether evidence is local, CI, hosted or operator-confirmed.


## Creator newsletters

Newsletter System 1.0 adds profile-scoped signup forms, explicit double opt-in, subscriber records and suppression statuses, CSV export, creator opt-outs, campaign drafts and an allow-listed email editor. Zoho Mail is used for single-recipient confirmation messages only; bulk campaigns use a separate Zoho Campaigns integration. Campaign sending remains locked until provider credentials, sender configuration, webhook secret and the production database switch are deliberately enabled. No Stripe prices, Checkout configuration or billing entitlements are changed.
