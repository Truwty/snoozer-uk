# Snoozer.uk — release and engineering status

**Last reviewed:** 3 December 2026  
**Default branch:** main  
**Reviewed main commit:** a8bd94e4dacc30091f4076419d0128af2c287d9b

## Live platform state

| System | Verified state on 3 December 2026 |
| --- | --- |
| Main website | Render service `snoozer-uk-production`; ID `srv-dbts6jon74is73en2rjg`; Frankfurt; Node; Free plan; follows `main`; commit auto-deploy enabled |
| Primary website URL | https://snoozer.uk |
| Render-generated URL | https://snoozer-uk-staging.onrender.com (the generated slug remains `snoozer-uk-staging`; it was not renamed) |
| Latest main deployment | Render deploy `dep-dc8hnjom7kps73fn09g0`; status `live`; merge commit `a8bd94e4dacc30091f4076419d0128af2c287d9b`; completed 3 December 2026 at 07:38:34 UTC |
| Status page | Separate Render service `snoozer-status`; ID `srv-dc4o01ajnfac73aclejg`; Frankfurt; Free plan; repository `Truwty/snoozer-status`; https://snoozer-status.onrender.com |
| Supabase | Production project ref `edgptbiwswcdmmxzwhxv`; region eu-west-1; ACTIVE_HEALTHY; PostgreSQL 17.12.0.000 |
| Latest production migration | `20261203073050_owner_control_centre_4_foundations` |
| Publications scheduler | `snoozer-publications-v1`; every minute |
| Analytics cleanup | `snoozer-analytics-cleanup-v1`; every five minutes |
| Owner automation scheduler | `snoozer-owner-automation-tick`; active every minute; no rules configured at release |

Render's service API still reports an empty `healthCheckPath`, while the repository Blueprint specifies `/health/live`. The new application instance's own startup check explicitly reported `Web service health check passed`; reconcile the Render provider setting separately before claiming that Render's configured health-check path itself is set.

The Status page has its own code repository and Render service. The Snoozer application repository contains the Supabase status-page schema and Owner-facing controls. Do not confuse the separate frontend service with the main profile application.

## Latest main release — Owner Control Centre 4.0

- PR [#202 — Owner Control Centre 4.0](https://github.com/Truwty/snoozer-uk/pull/202) is merged.
- Main is at `a8bd94e4dacc30091f4076419d0128af2c287d9b`.
- The production Render deployment above is live on that exact commit.
- The connected production Supabase project accepted migration `20261203073050_owner_control_centre_4_foundations`. The repository migration filename was aligned to this recorded version before merge.
- CI run [#47058653365](https://github.com/Truwty/snoozer-uk/actions/runs/47058653365) completed successfully on the final PR source head. The aggregate `validate` check passed with security/quality and all five browser shards.
- Render's production build completed successfully, TypeScript passed, all 74 static pages generated, and the startup script reported its health check passed.
- Direct external HTTP probing of the website could not be completed from the ChatGPT execution environment because its DNS resolution could not resolve the public hostnames. The Render deployment API, `deploy_ended` success event, application readiness log and service startup logs were checked instead.

### Owner Control Centre 4.0 workspaces

| Area | Delivered capability |
| --- | --- |
| Dashboard 2.0 | Existing Owner overview retained; per-Owner hidden modules, 7/30/90-day activity range, pinned internal destinations and quick actions |
| Infrastructure Centre | Protected application health, optional read-only Render metadata, provider status and bounded PostgreSQL cron inventory |
| Financial Centre | Read-only reporting from the existing LIVE Stripe configuration; MRR by currency, paid invoice totals by month and aggregate CSV export, plus Snoozer entitlement and price overview |
| Advanced Moderation | Existing report/case/appeal actions retained; queue totals, search and case-state filters added |
| Community operations | Unified view of existing Discord, Yapper and cross-platform support read models; dedicated provider pages remain in place |
| Global Feature Management | Private feature registry, deterministic account rollouts, AAL2-gated changes and audit history |
| Automation Engine | Scheduled daily/weekly Europe/London internal Owner reminders with idempotent run history and per-Owner notifications |
| Dashboard preferences | Private, whitelisted per-Owner module visibility, activity range and pinned routes |

The 4 initial feature flags were seeded disabled. Feature flags remain inert until a feature module explicitly calls the evaluator. Automation rules, runs and generated notifications are empty at release; the scheduled tick is active but has no user-defined rules to execute.

The five new private tables have RLS enabled and direct `SELECT` revoked from `authenticated` and `service_role`. The new public RPCs use fixed empty search paths and database-side Owner checks; mutations require the existing Owner AAL2 gate and write to the Owner audit log.

### Release safety and integration checks

- No existing Stripe products/prices, Checkout configuration, webhook secrets, subscriptions, customer records or Snoozer entitlements were modified.
- Render's Premium startup audit on the new instance reported Checkout enabled, six live prices verified, and the configured Stripe account and billing portal verified.
- Stripe reporting is read-only. MRR is normalised recurring list-price value before discounts/coupons and taxes, excludes metered usage, and is not cash received. Invoice totals are gross paid invoice totals before refunds/credit notes, not net payouts.
- Discord worker startup, permission preflight, Gateway connection and configured guild match were logged. Discord Presence initial/targeted refresh succeeded.
- The Yapper worker started after web readiness and registered 28 commands. Its registration log is not a substitute for a full external guild/provider health assertion.
- The optional infrastructure-page Render API panel requires a read-only `RENDER_API_KEY` in the web service environment. The Owner page safely reports not configured/unavailable when this credential is absent; its configuration was not asserted from the Render service metadata API.
- Existing Owner 3.0 routes, account/session security, profile/Studio functionality, Discord/Yapper worker credentials and billing entitlement flows remain the source of truth.

## Product boundary

Snoozer sells its own Plus, Pro and Studio subscriptions. The operator has confirmed that live subscriptions and payments work. General product, documentation and optimisation work must not disable Checkout, change the six approved LIVE GBP prices, replace Stripe credentials/webhooks, or alter customer entitlements. Handle billing changes as a dedicated, explicitly approved and tested change.

The creator marketplace, seller onboarding, creator memberships and Stripe Connect are retired. Historical sandbox tables and migrations remain for audit; they are not active products.

The replacement achievement programme is in main and the production migration history. Its cosmetic shop code is implemented, but the live Studio shop currently reports that no cosmetics are listed. Do not claim there is an available paid cosmetic until a current approved offer is present and the server-side live Checkout gates have been verified.

Spotify OAuth/API access and Now Playing are not implemented. Use official Spotify embeds only.

## Security and operations requiring action

The connected Supabase security snapshot on 2 December reported:

1. Leaked-password protection is disabled. Enable it in Supabase Auth settings if the production plan supports it, then verify the setting.
2. Security advisors flagged SECURITY DEFINER functions executable by anon and authenticated. Continue reviewing the complete existing function inventory; the Owner 4.0 functions were checked separately and have the intended role grants.
3. The advisor reported RLS-enabled tables without policies and unused indexes. The reviewed Owner 4.0 private tables have RLS and no direct client/service-role table grants. Do not add broad policies merely to silence informational notices.
4. Render's provider-reported `healthCheckPath` remains empty even though `render.yaml` specifies `/health/live`; reconcile that provider configuration.
5. A production restore drill and a formal independent penetration test were not evidenced in this review.

A clean CI run or source review is not a penetration test and does not guarantee that no vulnerability exists.

## Source of truth

- [Documentation index](README.md)
- [Feature ledger](feature-ledger.md)
- [Owner Control Centre 4.0 implementation and operating boundaries](owner-control-centre-4.md)
- [Security audit](security-audit.md) and [threat model](threat-model.md)
- [Render release procedure](deploy-render.md)
- [Supabase operations](setup-supabase.md)
- [LIVE subscription safeguards](premium-live-launch.md)
