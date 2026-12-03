# Snoozer Seasonal Worlds 3.0

**Release state:** Implementation branch; not merged or deployed  
**Branch:** `feature/seasonal-worlds-3`  
**Pull request:** #210 (draft)  
**Canonical timezone:** `Europe/London`  
**Last checked:** 3 December 2026

## Release boundary

This feature extends Snoozer's existing design tokens, seasonal calendar, achievement award ledger, profile-cosmetic equipment, cosmetic shop, one-time cosmetic purchase flow, Owner Control Centre, and community announcement delivery. It must not introduce a second inventory, a second checkout system, a new payment processor or an alternate Owner permission path.

The Google Tag Manager container `GTM-TXJN3PVD` was already present, consent-gated, merged and live before this branch started. Phase 0 therefore verifies and preserves that release; it must not add a second loader.

## Six annual event windows

All start and end dates are inclusive London-local calendar dates.

| Event | Annual window |
| --- | --- |
| New Year's | 28 December–5 January; event year is the January year |
| Valentine's | 12–16 February |
| Halloween | 25 October–1 November |
| Thanksgiving | Monday–Sunday around the fourth Thursday in November |
| Snoozer Anniversary | 9–15 November, centred on 12 November |
| Christmas | 5–27 December |

Thanksgiving is derived from the fourth Thursday, not a fixed day number. The event calculator is pure and resolves the active event on each server render. The application does not depend on a scheduled job to switch its root theme.

## Sixteen-phase delivery ledger

The sixteen phases below include the prerequisite GTM verification as Phase 0. “Implemented in branch” is not the same as production release.

| Phase | Scope | Current state |
| --- | --- | --- |
| 0 | Verify supplied Google Tag Manager container and Search Console prerequisite; preserve consent policy and avoid duplicate scripts | **Complete before this branch.** Container is already live. Seasonal source reuses it unchanged. |
| 1 | Repository, schema, payment, ownership, Owner security and provider discovery | **Complete.** The branch reuses existing platform boundaries. |
| 2 | Canonical calendar, London-time calculations, annual campaign records, Owner override and automatic theme resolution | **Implemented in branch; CI/release verification pending.** |
| 3 | Six site palettes, theme selection, announcement strip, reduced-motion and creator-domain protection | **Implemented in branch.** Final production visual regression and host checks remain. |
| 4 | Six seasonal art directions and original creative assets | **Partially complete.** Existing lookbook and launch carousel were reused; six editable one-page copies were filed in Canva. Further Canva AI generation was blocked by the connected account's exhausted AI-credit quota. The originals have not been changed. |
| 5 | 36 seasonal cosmetics, six visual slots per event, Studio equipment and safe catalogue integration | **Implemented in branch.** The entries use the existing achievement and equipment ledgers and remain unlisted/unpriced. |
| 6 | Permanent public collection archive and seasonal shop family filter | **Implemented in branch.** Archive RPC exposes catalogue metadata only, not customer ownership. |
| 7 | Seasonal challenges, activity check-in, points ledger and reward claims | **Implemented in branch; validation pending.** Claims use server-side checks and existing awards. |
| 8 | Free seasonal giveaways, eligibility/rules confirmation, one entry per account, random draw and private winner notification | **Implemented in branch; validation pending.** Database enforces free entry; no purchase or subscription is accepted. |
| 9 | One-time cosmetic promotions, exact Stripe Coupon restrictions, redemption reservations and webhook reconciliation | **Implemented in branch; validation and financial release gates pending.** No seasonal LIVE Coupon has been activated and no new Price/Product has been created. |
| 10 | AAL2 Owner controls for campaigns, overrides, challenges, daily rewards, giveaways and promotion drafts | **Implemented in branch; validation pending.** All writes use the existing Owner authentication and audit path. |
| 11 | Seasonal event announcement drafts connected to the existing community announcement system | **Implemented in branch.** An AAL2 Owner action saves drafts only. |
| 12 | Discord and Yapper announcement dispatch through existing provider workers and receipts | **Existing dispatch path reused.** Owner can review a seasonal draft and choose website, Discord and/or Yapper in the existing announcement centre. Live delivery verification remains. |
| 13 | Social campaign content for the six events across connected channels | **Partially complete.** Six Threads-only Metricool drafts are saved with auto-publish disabled. Existing Canva carousel was split into six editable copies. Instagram/TikTok need a full-resolution exported image asset; YouTube video is intentionally not produced. |
| 14 | Full security, migration, unit, mobile/browser, accessibility, performance and visual regression validation | **In progress.** CI is running against PR #210. Production database migration and browser smoke evidence are not yet complete. |
| 15 | Production migration rehearsal, apply Supabase changes, merge to main, deploy to Render, verify live site and provider/database state | **Not started.** This is the final release gate after all preceding checks pass. |

## Seasonal theme and creator-brand boundary

The global seasonal theme is resolved only for Snoozer's canonical host and its `www` alias. Render preview/staging aliases and creator-owned custom domains are excluded. Creator profile appearances remain in the existing profile-owned appearance and token model. The seasonal root must not overwrite a creator's authored background, theme, effects or cosmetic equipment.

## Existing cosmetic and ownership model

- Account ownership remains in `snoozer.achievement_awards`.
- Profile equipment remains in `snoozer.profile_cosmetic_equipment`.
- Fixed effect variants remain in `snoozer.profile_cosmetic_catalog`.
- The six seasonal effects per event are frame/border, avatar, name, background, links and glow.
- Catalogue rows do not grant awards. A reward claim must grant through the existing award RPC.
- All 36 new catalogue items are `shop_enabled=false`. No new Stripe Product, Price, or price mapping is inserted by the catalogue migration.

## Seasonal promotions and payments

A future seasonal discount may apply only to one approved seasonal cosmetic and one one-time GBP payment. It must be backed by the existing Owner-reviewed LIVE Price/Product mapping. The checkout record stores original amount, discount and final amount, and the webhook revalidates the exact Checkout Session, Line Item, PaymentIntent, Price and Coupon before fulfillment.

Plus, Pro and Studio subscription Prices, subscriptions, customer records, entitlements, payment methods and existing webhooks are outside this feature. Do not activate a new seasonal promotion until the LIVE Price mapping, Product metadata, tax treatment, legal disclosures and Owner review all pass. No promotion is currently live.

## Giveaways and privacy

Giveaways are free to enter. The database check requires `purchase_required=false`. Entry requires a verified account, current rules version, and explicit 18+ eligibility confirmation. A unique key enforces one entry per account per giveaway. The draw is Owner AAL2-only, random, idempotent and audited. Public event reads expose entry count and the visitor's own entered state but never winner account identity or entrant IDs.

A completed draw creates a private generic account notification. Optional email delivery uses the existing notification queue. The Terms and Privacy pages disclose entry conditions and the limited account-linked data retained for administration and audit.

## Existing integrations

- Google Tag Manager: existing opt-in loader only; no duplicate.
- Discord/Yapper: seasonal drafts use the existing Owner announcement queue. Delivery remains a separate reviewed Owner action.
- Metricool: six seasonal Threads-only drafts are stored as drafts with `autoPublish=false`.
- Canva: the existing seven-page lookbook and six-page event carousel were reused; six single-page copies were placed in the dedicated Event Posts folder. Canva AI-credit quota prevented creating five additional original designs in this session.
- No existing weekly Metricool posts were edited, removed or replaced.

## Release and verification rules

1. Do not apply seasonal migrations to production before the complete CI matrix and local/disposable Supabase migration exercise pass.
2. Do not merge a red or incomplete PR.
3. After production migration, verify all nine seasonal migration versions and inspect the new RLS/grants/functions.
4. Merge only the tested feature branch to `main`.
5. Wait for and verify the exact Render deployment built from the merged main commit.
6. Verify `/health/live`, `/`, `/events`, `/collections`, Studio cosmetics, Owner seasonal controls, Terms and Privacy on the live canonical host.
7. Verify creator profile appearance, custom domain isolation, mobile breakpoints, reduced motion, keyboard focus and GTM consent behavior.
8. Record provider actions as pending, delivered or unavailable based on actual receipts. Never equate a queued post with a published post.

## Current environment state

- The seasonal migrations are not yet present in production Supabase's migration history.
- No seasonal Stripe Coupon has been activated and no seasonal Price/Product has been created.
- The feature branch is not merged to `main`.
- Render production deployment of this branch has not started.
- No seasonal social post has been published.
