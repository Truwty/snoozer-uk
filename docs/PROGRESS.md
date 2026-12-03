# Snoozer.uk — release and engineering status

**Last reviewed:** 3 December 2026  
**Default branch:** main  
**Reviewed main commit:** 450f85a7f85021765c7db6acd27261311eae5264

## Live platform state

| System | Verified state on 3 December 2026 |
| --- | --- |
| Main website | Render service `snoozer-uk-production`; ID `srv-dbts6jon74is73en2rjg`; Frankfurt; Node; Free plan; follows `main`; commit auto-deploy enabled |
| Primary website URL | https://snoozer.uk |
| Render-generated URL | https://snoozer-uk-staging.onrender.com (the generated slug remains `snoozer-uk-staging`; it was not renamed) |
| Latest main deployment | Render deploy `dep-dc8ku5dg1s2s73aab18g`; status `live`; merge commit `450f85a7f85021765c7db6acd27261311eae5264`; completed 3 December 2026 at 11:16:44 UTC |
| Status page | Separate Render service `snoozer-status`; ID `srv-dc4o01ajnfac73aclejg`; Frankfurt; Free plan; repository `Truwty/snoozer-status`; https://snoozer-status.onrender.com |
| Supabase | Production project ref `edgptbiwswcdmmxzwhxv`; region eu-west-1; ACTIVE_HEALTHY; PostgreSQL 17.12.0.000 |
| Latest production migrations | `20261203100353_profile_cosmetic_equipment`; `20261203104806_owner_cosmetic_sales_reporting`; `20261203110656_cosmetic_product_families`; `20261203110702_cosmetic_shop_family_filtering` |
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


## Latest main release — Cosmetics Shop Launch

- PR [#203 — Cosmetics Shop Launch](https://github.com/Truwty/snoozer-uk/pull/203) was squash-merged to main as `450f85a7f85021765c7db6acd27261311eae5264`.
- CI run [#47092899017](https://github.com/Truwty/snoozer-uk/actions/runs/47092899017) completed successfully on the exact tested PR head. The security/quality job, disposable PostgreSQL migration suite, all five Playwright shards and aggregate `validate` gate passed.
- Production Supabase applied and verified these forward-only migrations before merge:
  - `20261203100353_profile_cosmetic_equipment` — private account-owned cosmetic inventory/equipment catalogue, per-profile one-per-slot equipment, verified ownership and public published-profile rendering.
  - `20261203104806_owner_cosmetic_sales_reporting` — extends the authenticated Owner revenue snapshot with item/currency aggregates for active, refunded, disputed and fraud-held cosmetic receipts; separate from subscription MRR.
  - `20261203110656_cosmetic_product_families` — adds 17 unpriced/unlisted draft cosmetics: four static frames, two animated frames, four backgrounds, four name effects and three profile effects.
  - `20261203110702_cosmetic_shop_family_filtering` — extends the verified-user catalogue RPC with server-authored family labels for the Studio shop filters.
  - `20261203131457_cosmetic_dispute_reinstatement` — ties awards to exact purchases, preserves refund/fraud hold precedence, verifies live won disputes before reinstating only the affected cosmetic, and reports reinstated sales separately from open disputes.
- Production verification returned 26 catalogue entries, 23 profile-equipment options, six listed offers, six active GBP Price mappings and 17 new draft options with no Price mapping. The 17 drafts have `shop_enabled=false`; no Stripe Product/Price was created for them.
- The six existing one-time LIVE Stripe Product/Price mappings were read-verified (active one-time GBP, expected amount, product linkage and cosmetic slug metadata). No Stripe Products/Prices, subscription products, subscription records, payment methods, webhook secrets, customer records or plan entitlements were modified.
- The storefront includes All, Collectibles, Avatar Frames, Backgrounds, Name Effects, Profile Effects and Owned filters, text search and sorting. Owned products link into Studio → Profile Cosmetics for per-profile equip/unequip.
- Owner → Achievements → Cosmetic Shop retains the existing AAL2-protected catalogue and Price mapping controls. Owner → Financial Centre reports cosmetic sales by item separately from subscription MRR; the Owner CSV export includes aggregate item/state metrics but no buyer identifiers.
- Render service `srv-dbts6jon74is73en2rjg` is live on merge commit `450f85a7f85021765c7db6acd27261311eae5264`. Initial code deploy `dep-dc8ksqcs728c738affag` reached `live` at 11:14:15 UTC. A merge-only environment update set `SNOOZER_ACHIEVEMENT_SHOP_LIVE_ENABLED=true` and `SNOOZER_ACHIEVEMENT_SHOP_LEGAL_CONFIRMED=true`; the follow-up deploy `dep-dc8ku5dg1s2s73aab18g` reached `live` at 11:16:44 UTC.
- The follow-up instance startup reported Next.js ready and Render reported the primary URL `https://snoozer.uk` live. The Premium startup audit continued to report the existing subscription checkout enabled, six prices verified, and the Stripe account and billing portal verified.
- Cosmetic Checkout still requires the server-side `premiumLiveWebhookConfig()` and `zohoMailReady()` checks in addition to the two flags, Owner-reviewed database policy and an active listed Price. The Render environment-variable read interface is not available in this review, so the presence/readiness of Zoho API credentials and the live webhook secret was not independently read from the service. Do not infer cosmetic checkout readiness from the flags alone; check the Owner Cosmetic Shop page's live configuration status before treating a purchase journey as open.
- No live purchase was made as part of deployment verification. The 17 draft product-family options remain unpriced/unlisted; their sale requires a separate active LIVE GBP Price with the exact product metadata, Owner mapping/listing and tax/legal review.
- Direct external HTTP probing from the execution environment was unavailable because its DNS resolver could not resolve the public hostnames. Render's successful deploy event, application startup/readiness logs, build output (including `/studio/shop`, `/studio/cosmetics`, `/owner/revenue` and `/owner/revenue/export`) and production database/RPC checks were used as deployment evidence instead.

## Product boundary

Snoozer sells its own Plus, Pro and Studio subscriptions. The operator has confirmed that live subscriptions and payments work. General product, documentation and optimisation work must not disable Checkout, change the six approved LIVE GBP prices, replace Stripe credentials/webhooks, or alter customer entitlements. Handle billing changes as a dedicated, explicitly approved and tested change.

The creator marketplace, seller onboarding, creator memberships and Stripe Connect are retired. Historical sandbox tables and migrations remain for audit; they are not active products.

The replacement achievement programme and Cosmetics Shop Launch are in main and in the production migration history. The live Studio storefront has six existing listed GBP collectible offers whose LIVE Stripe Price/Product mappings were read-verified. The product catalogue contains 26 cosmetic entries in total: nine original collectible candidates and 17 newer draft options across static frames, animated frames, backgrounds, name effects and profile effects. The 17 new family options are deliberately unlisted and unpriced, so they display as coming soon and cannot be purchased.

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


## Seasonal Worlds 3.0 — implementation in progress (3 December 2026)

- Phase 0 GTM is already in production. Container `GTM-TXJN3PVD` was merged and deployed before this work; the Seasonal Worlds branch reuses the existing consent-gated global loader and must not add a duplicate.
- The approved work is being delivered on `feature/seasonal-worlds-3-implementation` under draft PR #211. It is not yet merged or deployed.
- Implemented in the current branch: London-local event calendar for all six approved event windows; the Thanksgiving fourth-Thursday/Monday–Sunday calculation; anniversary dates centred on 12 November; site-host isolation for creator custom domains; six theme token sets; root theme application; event announcement and `/events` page; one-minute local boundary refresh; database-backed Owner date overrides with RLS, narrow public read RPC, Owner AAL2 and audit logging; Owner `/owner/seasonal-worlds` screen; 36 seasonal cosmetic catalogue entries; seasonal shop family filter; public, read-only `/collections` archive.
- Seasonal cosmetics extend the existing `snoozer.achievement_catalog`, `snoozer.profile_cosmetic_catalog`, `snoozer.achievement_awards` ownership and `snoozer.profile_cosmetic_equipment` system. The migration does not issue awards or create Stripe Products/Prices/price mappings. All 36 new items are `shop_enabled=false` and remain unpurchasable.
- Production Supabase migrations for calendar overrides, the 36-item catalogue and shop archive have not yet been applied. Production migration changes are deferred until disposable Supabase CI, static checks, unit tests and full browser validation pass.
- No Stripe product, price, subscription, payment method, checkout, webhook secret, customer record or entitlement has been changed. No promotion is active.
- Remaining work: full seasonal page-level visual design and original artwork; previewable seasonal cosmetics; challenge/reward/points/community events; promotion configuration and analytics (without making financial changes); complete Owner operations; Discord/Yapper notification integration; six Canva creative packages and Metricool drafts; full security/accessibility/performance/visual regression; migration rehearsal; production migration, merge and Render deployment.
- Do not mark the project complete until updated CI passes, all migrations are applied and verified, the PR is merged to `main`, Render reports the exact release deployment live, and production smoke tests pass.

