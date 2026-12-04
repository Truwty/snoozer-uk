# Snoozer.uk — release and engineering status

**Last reviewed:** 4 December 2026  
**Default branch:** main  
**Reviewed main commit:** 37d3fbb24859408282985621194dae817463be13

## Live platform state

| System | Verified state on 4 December 2026 |
| --- | --- |
| Main website | Render service `snoozer-uk-production`; ID `srv-dbts6jon74is73en2rjg`; Frankfurt; Node; Free plan; follows `main`; commit auto-deploy enabled |
| Primary website URL | https://snoozer.uk |
| Render-generated URL | https://snoozer-uk-staging.onrender.com (the generated slug remains `snoozer-uk-staging`; it was not renamed) |
| Latest main deployment | Render deploy `dep-dc9dh1ivcj2c73d2cang`; status `live`; merge commit `37d3fbb24859408282985621194dae817463be13`; completed 4 December 2026 at 15:15:50 UTC |
| Status page | Separate Render service `snoozer-status`; ID `srv-dc4o01ajnfac73aclejg`; Frankfurt; Free plan; repository `Truwty/snoozer-status`; https://snoozer-status.onrender.com |
| Supabase | Production project ref `edgptbiwswcdmmxzwhxv`; region eu-west-1; ACTIVE_HEALTHY; PostgreSQL 17.12.0.000 |
| Latest production migrations | `20261203100353_profile_cosmetic_equipment`; `20261203104806_owner_cosmetic_sales_reporting`; `20261203110656_cosmetic_product_families`; `20261203110702_cosmetic_shop_family_filtering`; `20261204094458_profile_media_moderation_discord_rate_limits`; `20261204094542_achievement_progress_primary_key_and_fk_indexes`; `20261204111441_expanded_profile_design_library`; `20261204150726_analytics_v2_period_snapshot` |
| Publications scheduler | `snoozer-publications-v1`; every minute |
| Analytics cleanup | `snoozer-analytics-cleanup-v1`; every five minutes |
| Owner automation scheduler | `snoozer-owner-automation-tick`; active every minute; no rules configured at release |

Render's service API still reports an empty `healthCheckPath`, while the repository Blueprint specifies `/health/live`. The new application instance's own startup check explicitly reported `Web service health check passed`; reconcile the Render provider setting separately before claiming that Render's configured health-check path itself is set.

The Status page has its own code repository and Render service. The Snoozer application repository contains the Supabase status-page schema and Owner-facing controls. Do not confuse the separate frontend service with the main profile application.

## Latest main release — Deeper Creator Analytics 2.0 (4 December 2026)

- PR [#221 — Deeper Creator Analytics 2.0](https://github.com/Truwty/snoozer-uk/pull/221) is merged into `main`.
- Merge commit: `37d3fbb24859408282985621194dae817463be13`.
- Production Supabase migration `20261204150726_analytics_v2_period_snapshot` is recorded as migration 243. The snapshot function is owner-verified, SECURITY DEFINER with an empty search path, executable by `authenticated` only, and reads existing aggregate tables with RLS and direct SELECT denied to client/service roles.
- Final PR CI run [#47361586403](https://github.com/Truwty/snoozer-uk/actions/runs/47361586403) passed on head `d00bfe044f2e966c9e997083f9ddf5bb80bc4d4f`: complete-history secret scan, dependency/policy audit, ESLint, TypeScript, unit/database tests, all five Playwright shards and aggregate `validate`.
- Render production deploy `dep-dc9dh1ivcj2c73d2cang` is `live` on the exact merge commit. The successful deploy event completed at 15:15:50 UTC on 4 December 2026.
- Production build compiled successfully, TypeScript passed, and the build dependency audit reported zero vulnerabilities. The runtime started Next.js and logged `Ready`; Render confirmed the primary URL `https://snoozer.uk`.
- The premium-live startup check verified checkout remained enabled, the six configured prices, billing account and billing portal. No Stripe products, prices, checkout configuration, webhooks, subscriptions, customer records or Snoozer plan entitlements were changed.

## Previous main release — Owner Control Centre 4.0

- PR [#202 — Owner Control Centre 4.0](https://github.com/Truwty/snoozer-uk/pull/202) is merged.
- At that release, main was at `a8bd94e4dacc30091f4076419d0128af2c287d9b`.
- The production Render deployment for that release was live on its exact commit; the service has since advanced.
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


## Seasonal Worlds 3.0 (3 December 2026)

- PR #210 is merged to `main` as `f23505fbdbd17d2b823880c434e9ecfbc68400d1`.
- Render production deployment `dep-dc8tchcipgvc73fma4a0` is live. Next.js 16.4.6 reported Ready; internal `/health/live` passed; Discord and Yapper workers were started after web readiness.
- Production subscription safeguards remained intact: the Render prestart check reported checkout enabled, six LIVE prices verified, account verified and billing portal verified.
- All nine seasonal SQL migrations are applied to production and their local filenames match Supabase's recorded versions: `20261203203621`, `20261203203635`, `20261203203637`, `20261203203640`, `20261203203642`, `20261203203644`, `20261203203647`, `20261203203649`, `20261203203651`.
- Production read-back confirms 36 seasonal cosmetics seeded and all unlisted/unpriced. RLS, no direct table SELECT, empty definer search paths and intended RPC privileges were verified.
- Seasonal code CI run `47199609853` passed the security/quality job, all five browser shards and validation.
- The scheduled production health workflow now probes `/events`, `/collections`, `/terms` and `/privacy` with content markers, in addition to liveness, readiness, sign-in and recovery routes.
- Metricool contains six event-specific Threads drafts with `draft=true` and `autoPublish=false`. Six original non-AI 1080×1350 JPEG event cards are packaged in the downloadable `snoozer_seasonal_worlds_social_assets.zip`. They have not yet been attached to Metricool, and no seasonal post has been published.
- Instagram/TikTok seasonal drafts and YouTube video remain incomplete; existing scheduled content across these channels was not modified.
- Canva's existing lookbook, launch carousel and six editable event copies remain unchanged. No additional AI artwork or paid design route was used.
- No seasonal LIVE Stripe Coupon, Price, Product or promotion was created or activated. No giveaway prize or live giveaway was configured. Existing Plus/Pro/Studio prices, active subscriptions and entitlements were not changed.
- A separate interactive browser session against the external canonical domain was unavailable in this run. The Render internal health endpoint passed and the new scheduled workflow will provide continuous external route probes.



## Security & Codebase Remediation — 4 December 2026

**Remediation branch:** `security/full-codebase-remediation-2026-12-04`  
**Pull request:** [#217 — Security & Codebase Remediation](https://github.com/Truwty/snoozer-uk/pull/217)  
**Baseline commit:** `a9c1da634f472c5f96b962763f9c010835686ea2`  
**Validated PR head:** `c9974801a155f05ea0508b0382866f3cd18fe69d`  
**PR full CI:** [run #47311618048](https://github.com/Truwty/snoozer-uk/actions/runs/47311618048) — all jobs successful.  
**Merged commit:** `4a27770936628be835bc1c477f519796a4e5a070`  
**Post-merge CI:** [run #47312299497](https://github.com/Truwty/snoozer-uk/actions/runs/47312299497) — successful.  
**Render:** `dep-dc98vrp5efls73aiscv0` — live on the merged commit.

### Verified work in the branch

- Reconciled the production migration registry and repository: all 241 applied migration versions have matching files; restored the three applied production migrations absent from Git and removed three obsolete repository-only migrations.
- Added central moderation checks to public media, Discord Presence, avatar/gallery, alias, domain and public metadata lookups.
- Restored the service-only Discord Creator verification RPC and moved ticket cooldown enforcement into the ticket-creation transaction.
- Removed an unnecessary PUBLIC execute ACL from the private profile-retirement trigger function.
- Added a primary key to the achievement progress ledger and safe FK-index creation.
- Hardened OAuth identity linking with a short-lived pending-user binding and same-user callback checks.
- Preserved caller abort signals across shared Supabase fetch timeouts and handled aborted Discord Presence request streams.
- Tightened the post-merge CI fast path to verify the exact workflow, event, commit and successful aggregate job.
- Refreshed this progress record's companion documents: `docs/security-audit.md` and `docs/threat-model.md`.

### Production database and code release complete

Both production migrations below were applied and verified in the connected production project. PR #217 was squash-merged as `4a27770936628be835bc1c477f519796a4e5a070`; main CI run [#47312299497](https://github.com/Truwty/snoozer-uk/actions/runs/47312299497) passed on that SHA; and Render deploy `dep-dc98vrp5efls73aiscv0` is live on the exact merge commit.

1. `20261204094458_profile_media_moderation_discord_rate_limits`
2. `20261204094542_achievement_progress_primary_key_and_fk_indexes`

The new app instance logged its internal startup health check as passed. The Discord worker opened its Gateway and Yapper came online. The Premium billing startup audit verified Checkout, six live prices, the account and the billing portal. No payment catalogue or subscription data was modified.

The separate Status project includes the canonical `/trusnooze` profile-probe path correction (commit `f1bf1be0cfa7ac66b77efd83a6dc6a0aaebe5005`), preserved by main commit `5a615d5affad52d13cb23024b098327eca78583a`. Status CI run [#47315927856](https://github.com/Truwty/snoozer-status/actions/runs/47315927856) passed and Render deploy `dep-dc99ajlg1s2s73aceucg` is live. Profile response times remain variable around the 2-second monitor threshold; this is a performance follow-up, not a confirmed outage.

A direct external HTTP probe was unavailable from the execution environment due DNS resolution failure. Do not describe the external browser smoke test as complete; Render's internal startup health check and deployment event are the verified evidence.

### Operator configuration and performance follow-up still required

- Supabase Auth Manual Linking is disabled in production, as shown by Auth `404: Manual linking is disabled` logs. Enable it in Authentication settings to restore Discord identity linking.
- Supabase leaked-password protection is disabled according to the current Security Advisor. Enable it in Auth settings if the project's plan supports it.
- Render's service metadata still reports a blank health-check path even though `render.yaml` specifies `/health/live`. The route exists and the new instance passes its startup self-check; the provider-level setting remains discrepant.
- The separate Status monitor's public profile probe still occasionally exceeds 2 seconds after correcting the canonical route. Keep the monitor threshold; investigate the public profile SSR/RPC path separately.

See `docs/security-audit.md` for the evidence, counts and review limitations, and `docs/threat-model.md` for the updated threat boundaries.

## Expanded Profile Design Library — 4 December 2026

**Pull request:** [#218 — Expanded Profile Design Library](https://github.com/Truwty/snoozer-uk/pull/218)  
**Validated PR head:** `b1ceef6c1fa0368a6f4b4e7557712feed9f07d50`  
**Full PR CI:** [run #47323537242](https://github.com/Truwty/snoozer-uk/actions/runs/47323537242) — successful; security/quality, unit/database suite, all five Playwright shards and aggregate `validate` passed.  
**Merged commit:** `63f70429cd334edf87a7a42b121248ccdc85bfe5`  
**Post-merge CI:** [run #47324138578](https://github.com/Truwty/snoozer-uk/actions/runs/47324138578) — successful on the exact merge commit. The repository's post-merge fast path verified the successful PR CI before accepting the aggregate validation result.  
**Production Supabase migration:** `20261204111441_expanded_profile_design_library` — applied and verified in project `edgptbiwswcdmmxzwhxv`. Production migration registry now contains 242 versions; the repository filename exactly matches the recorded production version.  
**Render:** deployment `dep-dc9a3crrjlhs73fpa5hg` — `live` on the exact merge commit at 11:21:46 UTC on 4 December 2026.

### Delivered catalogue and Studio integration

- Six avatar frames: Laurel and Prism Ring (Plus); Signal and Starlight (Pro); Shard and Halo (Studio).
- Five entrance animations: Float and Wipe (Plus); Pop and Unfold (Pro); Snap (Studio). All eight existing profile element targets accept the new identifiers.
- Nine visual treatments: Topographic and Film Grain backgrounds (Plus), Silk Flow (Pro) and Light Leak (Studio); Falling Leaves particles (Plus), Ribbons and Glow Motes particles (Pro); Etched border (Pro) and Beacon border (Studio).
- Six editable effect presets: Field Notes and Soft Focus (Plus); Wildflower, Tidal Glass and Silver Screen (Pro); Night Orbit (Studio).
- Six new first-party template compositions — Monolith, Signal Path, Contour, Prism Cut, Solstice and Atelier Grid — across the four existing palettes. The built-in library now contains 144 designs across 36 compositions.
- Added the Design Library tab to the existing Advanced Profile Designer. The desktop navigation uses six columns and retains the existing responsive breakpoints. New background treatments avoid allocating the existing generic floating-node layer, keeping the new CSS treatments bounded.
- Existing saved themes, profile appearance storage, revision-checked saves, draft/publication flow, appearance transfer, backgrounds, videos, cursors, media and public ProfileCard renderer remain on the existing paths.

### Database and safety verification

- Applied the additive migration `20261204111441_expanded_profile_design_library`; no tables or customer/profile rows were added or rewritten.
- Production SQL read-back verified each new template/frame/animation/effect identifier, unknown-token rejection, and the Plus/Pro/Studio entitlement boundaries for Laurel, Snap, Field Notes and Night Orbit.
- The five replaced functions — `snoozer.valid_profile_appearance`, `snoozer.valid_profile_appearance_v2`, `snoozer.profile_designer_permitted`, `snoozer.valid_profile_effects` and `snoozer.effect_required_tier` — retained their pre-migration owner (`postgres`), immutable volatility, non-`SECURITY DEFINER` mode, empty search path and `postgres`-only execute ACL.
- No Stripe Products, Prices, Checkout settings, webhooks, subscriptions, customer records or subscription entitlements were changed. New effects are editable design tokens, not new cosmetic shop products.
- Render's build compiled successfully, TypeScript passed, all 74 static pages were generated, and the new application instance logged Next.js 16.4.6 `Ready in 1510ms`. Render recorded the deploy as `live` and emitted a successful `deploy_ended` event.
- The external canonical-domain browser probe could not be completed from this execution environment; do not describe that separate external smoke test as completed. Production release evidence is the successful Render build/deploy/readiness, exact deployed commit, full PR CI and production Supabase verification.



## Main baseline reconciliation — 4 December 2026

The previous top-level release pointer was still pinned to the Expanded Profile Design Library commit. The live main branch and Render service have since advanced:

- PR #219 — seasonal switching and daily reward date validation — merged as `0565162a2b6ca92759893438147d953b7e06499e`.
- PR #220 — Seasonal Worlds photo-led visual refresh and pinned announcements — merged as `d7af238e07e3ab686a86f7e39b1aa030b66c98c6`.
- Render production deploy `dep-dc9b71e0tbcc73de1q80` is live on the exact PR #220 merge commit. The successful `deploy_ended` event was recorded at 12:37:40 UTC on 4 December 2026.
- Production Supabase is `ACTIVE_HEALTHY` on PostgreSQL 17.12.0.000 with 242 recorded migrations; the latest at this baseline is `20261204111441_expanded_profile_design_library`.
- Render's provider metadata still reports an empty `healthCheckPath`; the application route and startup self-check remain separate evidence and must not be conflated with provider configuration.

## Deeper Creator Analytics 2.0 — complete and live (4 December 2026)

**Feature branch:** `feature/deeper-creator-analytics-2-0`  
**Baseline main commit:** `d7af238e07e3ab686a86f7e39b1aa030b66c98c6`  
**Merged application commit:** `37d3fbb24859408282985621194dae817463be13`  
**Pull request:** [#221 — Deeper Creator Analytics 2.0](https://github.com/Truwty/snoozer-uk/pull/221)  
**Production migration:** `20261204150726_analytics_v2_period_snapshot` (243 total migrations).

The current branch adds the bounded, owner-verified Analytics 2.0 snapshot reader and Studio reporting interface. The implementation is designed to reuse the existing daily view, link, traffic, country and campaign aggregates. It does not add new visitor tracking or modify Stripe configuration.

Production migration `20261204150726_analytics_v2_period_snapshot` has been applied successfully. Supabase now records 243 migrations, with this version at the end of the migration history.

### Production database verification

- The function `public.get_my_profile_analytics_snapshot(uuid,date,date,date,date)` exists, is owned by `postgres`, is `SECURITY DEFINER`, and has the fixed empty `search_path` setting.
- Execute permission is granted to `authenticated` only. Production read-back confirms `anon`, `service_role` and PUBLIC have no execute permission.
- The five private aggregate/campaign tables (`profile_view_days`, `profile_link_days`, `profile_traffic_days`, `profile_country_days` and `analytics_campaigns`) do not grant direct SELECT to `anon`, `authenticated` or `service_role`. Existing RLS controls remain enabled.
- The Supabase database advisor returned no finding for the new snapshot function. Existing unrelated advisor warnings were not altered as part of this feature.
- Project status remained `ACTIVE_HEALTHY` on PostgreSQL 17.12.0.000.
- The applied SQL reads existing aggregates only. It does not add an event intake path or change retention, collection, billing or customer data.

### CI and production release evidence

- Final full PR CI [run #47361586403](https://github.com/Truwty/snoozer-uk/actions/runs/47361586403) passed on the exact tested feature-branch head: full-history secret scan, dependency/policy audit, ESLint, TypeScript, unit/database tests and all five Playwright shards.
- PR #221 was squash-merged to `main` as `37d3fbb24859408282985621194dae817463be13`.
- Post-merge `main` CI [run #47362368913](https://github.com/Truwty/snoozer-uk/actions/runs/47362368913) passed.
- Render production deploy `dep-dc9dh1ivcj2c73d2cang` is `live` on the exact merge commit. The successful `deploy_ended` event was recorded at 15:15:50 UTC on 4 December 2026.
- Production build evidence: Next.js 16.4.6 compiled successfully; TypeScript passed; the route manifest included `/studio/analytics` and `/api/v1/analytics/export`; the app build generated the production route output; npm reported zero vulnerabilities.
- Runtime evidence: Next.js reported `Ready in 1695ms`; application startup logged `Web service health check passed`; Render confirmed the service live at the primary URL. Discord and Yapper workers started after web readiness.
- Premium startup audit on the new instance reported Checkout enabled, six live prices verified, Stripe account verified and billing portal verified.
- The production migration registry assigned version `20261204150726`; the repository migration filename matches `20261204150726_analytics_v2_period_snapshot.sql`.
- Direct external interactive browser probing of the canonical domain was unavailable from this execution context. The authenticated Studio journeys, exports, search/sort controls and mobile layout were exercised by the five-shard Playwright suite against disposable Supabase test environments; production runtime readiness was checked from Render logs and deploy events.

### Final product and safety outcome

- Studio now has Overview, Performance, Links, Campaigns, Traffic and Reports sections with UTC period comparisons, retention-limited reporting, link/campaign intelligence, coarse traffic/device reporting, deterministic minimum-sample insights and private CSV exports.
- Existing analytics collection, privacy signals, country opt-in/minimum threshold and per-plan retention remain intact. No persistent visitor IDs, fingerprints, new tracking cookies, raw IP storage or new analytics event intake was introduced.
- No Stripe Products, Prices, Checkout configuration, webhooks, subscriptions, customer records or Snoozer plan entitlements were changed.
- PR merge, production migration, full CI, Render deployment and runtime startup verification are complete.


## Expanded Interactive Widgets 2.0 — complete and live (4 December 2026)

**Feature branch:** `feature/expanded-interactive-widgets-2-0`  
**Tested feature head:** `4ba12fb5a458eebbf3c9568e21b90a32dce7b5c2`  
**Merged application commit:** `bbb5845f5403b5fc4b8f1161dfb143a37182ba54`  
**Pull request:** [#222 — Expanded Interactive Widgets 2.0](https://github.com/Truwty/snoozer-uk/pull/222)  
**Production migration:** `20261204174413_expanded_interactive_widgets_2_0` (244 recorded migrations).  
**Render deploy:** `dep-dc9fqc1srm7s73b66o8g` on the exact merge commit.

### Shipped functionality

- Expanded the creator widget schema to V3 and retained the V1/V2 validators for existing drafts and publications.
- Added Events & Schedule (up to eight entries), Project Progress (up to four), Milestone Timeline (up to twelve) and Team & Credits (up to six).
- Added the searchable Widget Library and Widget Canvas with Stacked, Split, Grid, Editorial and Compact presets; Compact, Balanced and Spacious gaps; per-widget Full/Half/Third widths; Left/Centre/Right alignment; drag ordering and accessible Up/Down alternatives.
- Extended the shared Studio/public profile renderer with responsive layouts and reduced-motion handling. The Page Builder still treats Widgets as one movable section and the original eight widgets' API/interactions remain intact.
- All twelve widgets remain available on Free, Plus, Pro and Studio. New widget links are restricted to HTTP/HTTPS; content is plain text. No arbitrary HTML/CSS/JS, provider scraping, external fetching, new visitor tracking or interaction tables were introduced.
- Guestbook, Poll and Reactions token handling, identity limitations, moderation and historical identifiers remain on their existing paths.

### Production database verification

- Supabase project `edgptbiwswcdmmxzwhxv` remained `ACTIVE_HEALTHY` on PostgreSQL 17.12.0.000.
- Migration `20261204174413_expanded_interactive_widgets_2_0` is recorded as the latest production migration (244 total).
- Both `snoozer.profiles.widgets` and `snoozer.published_profiles.widgets` now default new records to version 3.
- The ten existing drafts and 44 existing publications remain stored as version 2. All 54 existing payloads pass the current validator; zero invalid records were found. The migration did not backfill or rewrite historical JSON.
- A live production SQL probe accepted the default V3 payload and a valid event, and rejected a `javascript:` event URL and duplicate event IDs.
- Production schema constraints on drafts and publications continue to invoke `snoozer.valid_profile_widgets(jsonb)`.

### CI and release evidence

- Full PR CI [run #47390461749](https://github.com/Truwty/snoozer-uk/actions/runs/47390461749) passed on the exact tested feature head. Gitleaks secret scanning, dependency/policy audit (zero vulnerabilities), ESLint (zero errors; 15 warnings), TypeScript, unit/database tests and all five Playwright shards succeeded.
- Unit/database suite: 103 test files and 723 tests passed. Playwright shards passed 23, 22, 22, 22 and 23 tests respectively (112 browser tests total). Each browser shard completed a production build successfully.
- Post-merge CI [run #47391156887](https://github.com/Truwty/snoozer-uk/actions/runs/47391156887) completed its validation job successfully. The workflow intentionally skipped a duplicate full run because the exact PR head had already passed the full required CI suite.
- PR #222 was merged into `main` as `bbb5845f5403b5fc4b8f1161dfb143a37182ba54`.
- Render deploy `dep-dc9fqc1srm7s73b66o8g` is `live` on that exact SHA. The build emitted the `/studio/widgets` route; Next.js 16.4.6 reported ready in 1.624 seconds, the application's startup health check passed, and Render reported the service live with `https://snoozer.uk` as its primary URL.
- The Render provider metadata still has an empty `healthCheckPath`; this is distinct from the application's successful startup health check.
- An independent external browser smoke test against the canonical public profile route was not completed from this execution environment. The evidence above covers exact CI, production database read-back, Render deployment state and application startup/runtime logs.

### Billing and data boundaries

- No Stripe Products, Prices, Checkout settings, webhooks, subscriptions, customers, payment records or plan entitlements were changed.
- Existing profile drafts, publications and history were preserved. The migration is additive and validates V3 for new writes while keeping stored V1/V2 data readable.
- PR merge, production migration, full PR CI, Render deployment and startup health verification are complete.
