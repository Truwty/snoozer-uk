# Snoozer documentation

This directory contains the maintained product, engineering and operations guides. Use this index rather than relying on historical task notes or old implementation plans.

**Index updated:** 30 November 2026. Individual feature guides retain their own review dates; the current source, migrations and CI results remain authoritative where a guide and implementation differ.

## Start here

| Document | Purpose |
| --- | --- |
| [Progress and release state](PROGRESS.md) | Current main-branch and release boundary |
| [Continuation notes](CONTINUE.md) | Concise hand-off for the next engineering session |
| [Feature ledger](feature-ledger.md) | Current product capability inventory |
| [Architecture decisions](architecture-decisions.md) | Cross-cutting engineering decisions |
| [Threat model](threat-model.md) | Assets, trust boundaries and threat controls |
| [Security audit](security-audit.md) | Verified findings, residual risks and operator actions |
| [Studio 2.0 Phase 0 audit](studio-2.0-phase0-audit.md) | Current Studio route, architecture, Supabase and test baseline |
| [Studio 2.0 Phase 1 implementation](studio-2.0-phase1-implementation.md) | Five-workspace navigation, context toolbar and regression coverage |
| [Studio 2.0 Phase 2 implementation](studio-2.0-phase2-implementation.md) | Owner-scoped profile switcher, dashboard overview and usage panels |
| [Studio 2.0 Phase 3 implementation](studio-2.0-phase3-implementation.md) | Three-panel Page Builder, page layers, preview selection and responsive editor workspace |
| [Studio 2.0 Phase 4 implementation](studio-2.0-phase4-implementation.md) | Advanced appearance panels, keyboard navigation, tier-safe designer and responsive styling |
| [Studio 2.0 Phase 5 implementation](studio-2.0-phase5-implementation.md) | Template discovery, profile-aware preview, filter persistence and editor handoff |
| [Studio 2.0 Phase 6 implementation](studio-2.0-phase6-implementation.md) | Link Manager summaries, search, visibility filters and safe ordering |
| [Studio 2.0 Phase 7 implementation](studio-2.0-phase7-implementation.md) | Widget Manager panels, readiness summaries and Guestbook moderation filters |
| [Studio 2.0 Phase 8 final acceptance](studio-2.0-phase8-final-acceptance.md) | Cross-phase browser acceptance, migration boundary and release gate |
| [Studio 2.0 preservation matrix](studio-2.0-preservation-matrix.md) | Feature-by-feature preservation and regression requirements |

## Operations

| Document | Purpose |
| --- | --- |
| [Render deployment](deploy-render.md) | Web service configuration and release procedure |
| [Supabase setup](setup-supabase.md) | Local and hosted database setup |
| [Operations](operations-free-tier.md) | Capacity, monitoring, backup and recovery |
| [Billing operations](billing-operations.md) | Subscription and webhook support |
| [Premium launch](premium-live-launch.md) | Current Snoozer-owned live subscription configuration |
| [Premium acceptance](premium-live-acceptance.md) | Acceptance record and operator attestation |
| [Dependency audit](dependency-audit.md) | npm audit policy and reviewed advisories |
| [Avatar cleanup](avatar-cleanup.md) | Private media cleanup operations |
| [Owner notification email](owner-notification-email.md) | Internal notification delivery |
| [Owner signup hook](owner-signup-hook.md) | Supabase Auth signup hook |
| [Yapper community bot](yapper-bot.md) | Yapper bot API, server layout, commands, Supabase state and manual setup |
| [Owner administration acceptance](owner-administration-acceptance.md) | Owner panel acceptance evidence |
| [Owner bans and appeals](owner-auth-bans-and-appeals.md) | Restriction and appeal flows |
| [Owner privacy fulfilment](owner20-privacy-fulfilment.md) | Privacy-request operations |
| [Safe erasure](owner20-safe-erasure.md) | Account erasure controls |

## Product and feature guides

| Area | Documents |
| --- | --- |
| Account security and rewards | [Account security](account-security-and-rewards.md), [Google OAuth](google-oauth-setup.md), [referrals](referrals.md) |
| Profiles and Studio | [Studio 2.0 Phase 0 audit](studio-2.0-phase0-audit.md), [Phase 1 implementation](studio-2.0-phase1-implementation.md), [Phase 2 implementation](studio-2.0-phase2-implementation.md), [preservation matrix](studio-2.0-preservation-matrix.md), [Profile blocks](profile-blocks.md), [Studio sections](studio-sections.md), [profile templates](profile-templates.md), [profile widgets](profile-widgets.md), [Advanced Profile Designer](profile-designer.md), [compact public bio](compact-public-bio.md) |
| Discovery and analytics | [Discovery](profile-discovery.md), [analytics](analytics.md), [analytics API](analytics-api.md), [browser methodology](analytics-browsers.md), [campaigns](analytics-campaigns.md), [views leaderboard](views-leaderboard.md) |
| Media and domains | [Custom domains](custom-domains.md), [scheduled publications](scheduled-publications.md), [public widgets](public-widgets.md) |
| Integrations | [Discord presence](discord-presence.md), [Spotify embeds](spotify-integration.md), [YouTube widget](youtube-widget.md), [Ko-fi webhook](kofi-webhook.md), [Stripe sandbox](stripe-sandbox.md) |

## Document rules

- Keep configuration and command examples aligned with `package.json`, `.env.example`, CI and the Render/Supabase configuration.
- Put a review date on operational and security documents; update the index when documents are added, moved or removed.
- Distinguish implementation, automated tests, hosted acceptance and operator attestation. They are not interchangeable.
- Never place live secrets, webhook signatures, customer records or private personal details in documentation.
- Historical migration files and financial records are retained for audit; retired product functionality must not be described as currently available.
- When in doubt, inspect source and migrations first and correct the document instead of guessing.
