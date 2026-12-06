# Snoozer documentation

**Index reviewed:** 4 December 2026.

This index lists the maintained product, engineering, security and operating guides. Feature-phase plans, one-off hand-offs and superseded audits have been removed from the active documentation set. The current source, production migration registry and latest CI evidence take precedence where a document and implementation disagree.

## Start here

| Document | What it covers |
| --- | --- |
| [Release and engineering status](PROGRESS.md) | Main commit, live deployments, Supabase state, CI boundaries and outstanding operator actions |
| [Feature ledger](feature-ledger.md) | What exists, what is retired and what is not confirmed live |
| [Seasonal Worlds 3.0](seasonal-worlds-3.md) | Six event windows, architecture, rewards, giveaways, seasonal cosmetics, promotion/payment boundaries and 16-phase release evidence |
| [Owner Control Centre 4.0](owner-control-centre-4.md) | Owner dashboard, infrastructure, read-only financial reporting, dashboard preferences, feature registry, scheduled reminders and security boundaries |
| [Architecture decisions](architecture-decisions.md) | Cross-cutting application, data, identity and delivery rules |
| [Security audit](security-audit.md) | Dated production database and provider findings, with limitations |
| [Threat model](threat-model.md) | Assets, trust boundaries, threats and defensive controls |
| [Design system](design-system.md) | Shared visual tokens, component rules, accessibility and responsive behaviour |

## Engineering and operations

| Document | What it covers |
| --- | --- |
| [Render deployment](deploy-render.md) | Current web and status services, configuration drift and release procedure |
| [Supabase setup](setup-supabase.md) | Local stack, hosted migrations, Auth, OAuth and server credentials |
| [Free-tier operations](operations-free-tier.md) | Capacity, scheduled jobs, provider limits, backups and recovery |
| [Dependency audit](dependency-audit.md) | npm audit policy and dependency update procedure |
| [Avatar and media cleanup](avatar-cleanup.md) | Private Storage cleanup queue and safe operator command |
| [Scheduled publications](scheduled-publications.md) | Immutable scheduled snapshots and the active Supabase cron job |
| [Status 2.0 integration](status-page.md) | Separate public frontend, Supabase probes, cron jobs and Owner controls |
| [Community notifications](community-notifications.md) | Shared announcement model, website feed, Discord/Yapper delivery, preference synchronisation and operations |

## Product and account guides

| Area | Documents |
| --- | --- |
| Account security, achievements and gifting | [Account security and rewards](account-security-and-rewards.md), [Google sign-in](google-oauth-setup.md), [Referral attribution](referrals.md) |
| Profile editor and rendering | [Profile blocks](profile-blocks.md), [Studio sections](studio-sections.md), [Profile designer](profile-designer.md), [Profile cosmetics](profile-cosmetics.md), [Templates](profile-templates.md), [Compact public bio](compact-public-bio.md), [Widgets](profile-widgets.md) |
| Discovery and engagement | [Creator discovery](profile-discovery.md), [Profile analytics](analytics.md), [Views leaderboard](views-leaderboard.md) |
| Profile delivery | [Custom domains](custom-domains.md), [Public widgets and embeds](public-widgets.md) |

## Billing and trust operations

| Document | What it covers |
| --- | --- |
| [Billing operations](billing-operations.md) | Current platform billing boundary, gifts and diagnostics |
| [Premium LIVE operations](premium-live-launch.md) | Protected live subscription catalogue and verification procedure |
| [Stripe sandbox](stripe-sandbox.md) | Isolated Stripe test-mode flows; never production |
| [Ko-fi webhook](kofi-webhook.md) | Optional platform donation receipts, separate from subscriptions |
| [Owner administration acceptance](owner-administration-acceptance.md) | Owner capabilities, AAL2 boundaries and operating safeguards |
| [Owner bans and appeals](owner-auth-bans-and-appeals.md) | Internal restrictions, provider bans and external appeals |
| [Owner notification email](owner-notification-email.md) | Account inbox, Zoho delivery and queue operation |
| [Owner signup hook](owner-signup-hook.md) | Supabase Before User Created Auth hook |
| [Privacy fulfilment](owner20-privacy-fulfilment.md) | Evidence-led export, retention and erasure workflow |
| [Restricted erasure executor](owner20-safe-erasure.md) | Irreversible deletion safeguards and feature gate |

## Integrations

| Document | What it covers |
| --- | --- |
| [Discord Presence and community worker](discord-presence.md) | OAuth identity linking, consent, worker modes and Discord setup |
| [Yapper community bot](yapper-bot.md) | Yapper bot operation, roles, channels, commands and destructive setup warning |
| [Spotify](spotify-integration.md) | Official Spotify embeds; no Spotify OAuth or Now Playing API |
| [YouTube](youtube-widget.md) | Creator-controlled YouTube embeds and visitor consent |
| [Public provider widgets](public-widgets.md) | GitHub/Discord summaries, Twitch and other bounded integrations |

## Documentation rules

- Update the relevant focused guide and this index when product behaviour changes.
- Put a review date on security, provider and operations documents.
- Distinguish source implementation, automated tests, hosted acceptance and operator attestation.
- Never describe a code path as live merely because a route, migration or feature flag exists.
- Do not include live secrets, recovery tokens, customer records, private email contents or unnecessary personal data.
- Do not rewrite applied migration files. Add a new migration for schema changes.
- Retain financial, security and compliance evidence that still serves an operational or audit purpose; remove only obsolete implementation plans and duplicate explanations.

- [Newsletter System 1.0](newsletter-system.md) — creator audiences, double opt-in signup, campaign drafts and delivery safeguards.
