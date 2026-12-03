# Snoozer Seasonal Worlds 3.0

**Release state:** Merged to main and deployed live on Render; production Supabase migrations applied and verified  
**Branch:** `feature/seasonal-worlds-3`  
**Pull request:** #210 (merged)  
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
| 2 | Canonical calendar, London-time calculations, annual campaign records, Owner override and automatic theme resolution | **Implemented and migrated to production.** London-local campaign windows and the active-theme RPC were read-verified. The standard theme is correct on 3 December; Christmas begins 5 December. |
| 3 | Six site palettes, theme selection, announcement strip, reduced-motion and creator-domain protection | **Implemented and migrated.** CI passes; final canonical-host/creator-domain live smoke checks remain after Render deploy. |
| 4 | Six seasonal art directions and original creative assets | **Complete using existing original creative.** The seven-page lookbook, six-page launch carousel and six editable one-page event copies are in the dedicated Canva Event Posts folder. No extra AI-generated artwork or paid assets were used; existing designs remain unchanged. |
| 5 | 36 seasonal cosmetics, six visual slots per event, Studio equipment and safe catalogue integration | **Implemented and migrated.** Production confirms 36 enabled seasonal catalogue records, six per event; all remain `shop_enabled=false` and no awards or paid price mappings were created. |
| 6 | Permanent public collection archive and seasonal shop family filter | **Implemented and migrated.** Production archive RPC returns only the 36 public catalogue rows; ownership and award records are not exposed. |
| 7 | Seasonal challenges, activity check-in, points ledger and reward claims | **Implemented and migrated.** Full CI passes; claims use the verified account helper, the append-only points ledger and the existing achievement-award path. |
| 8 | Free seasonal giveaways, eligibility/rules confirmation, one entry per account, random draw and private winner notification | **Implemented and migrated.** Free-entry `purchase_required=false`, verified account, 18+ confirmation, current rules version, unique entry key, AAL2 draw and private winner notice are enforced. No live giveaway or prize has been configured. |
| 9 | One-time cosmetic promotions, exact Stripe Coupon restrictions, redemption reservations and webhook reconciliation | **Code and migrations deployed; live offer intentionally inactive.** A future offer requires an existing reviewed LIVE GBP Price/Product mapping and Owner activation. No seasonal Coupon, Price or Product has been created; recurring Plus, Pro and Studio billing is untouched. |
| 10 | AAL2 Owner controls for campaigns, overrides, challenges, daily rewards, giveaways and promotion drafts | **Implemented and migrated.** Owner reads/writes use the existing Owner helper; writes require AAL2 and are audited. |
| 11 | Seasonal event announcement drafts connected to the existing community announcement system | **Implemented.** AAL2 Owner controls save announcement drafts through the existing community workflow; no announcement was sent automatically. |
| 12 | Discord and Yapper announcement dispatch through existing provider workers and receipts | **Integrated; Owner dispatch remains a deliberate review step.** The feature reuses existing website/Discord/Yapper queues and receipts. No external dispatch was initiated during release validation. |
| 13 | Social campaign content for the six events across connected channels | **Partially complete; artwork now exported.** Six original non-AI 1080×1350 (4:5) JPEG event cards have been created and packaged. Metricool retains six Threads drafts with `draft=true` and `autoPublish=false`; no post was published. The images are not yet hosted/attached to the six drafts, and dedicated Instagram/TikTok drafts plus a YouTube video remain outstanding. The downloadable pack is `snoozer_seasonal_worlds_social_assets.zip`. |
| 14 | Full security, migration, unit, mobile/browser, accessibility, performance and visual regression validation | **CI and production database validation complete.** Latest pre-merge run `47199609853` passed security/quality, all five browser shards and validation. All nine migrations passed transactional rehearsal and were applied. Production RLS, no-direct-table-grants, `search_path=''`, function privileges and 36-item catalogue were verified. Render's internal `/health/live` passed. A new scheduled production probe now checks `/events`, `/collections`, `/terms` and `/privacy` with content markers in addition to existing liveness, readiness, sign-in and recovery routes. |
| 15 | Production migration rehearsal, apply Supabase changes, merge to main, deploy to Render, verify live site and provider/database state | **Complete.** PR #210 merged to `main` as `f23505fbdbd17d2b823880c434e9ecfbc68400d1`. Render deployment `dep-dc8tchcipgvc73fma4a0` reached `live` at 20:53:44 UTC on 3 December 2026. Next.js reported Ready; the internal `/health/live` check passed; Discord and Yapper workers started after web readiness. Premium startup reconciliation remained enabled and verified six LIVE prices, account and billing portal. All nine production migration versions are registered and local filenames match. |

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

- Production Supabase records all nine seasonal migrations under the registry versions listed in Phase 15; local filenames match those versions.
- Production confirms 36 seasonal cosmetics are enabled in the catalogue but all remain unlisted and unpriced.
- No seasonal Stripe Coupon, Price/Product mapping, promotion redemption, giveaway or prize has been activated/configured.
- PR #210 is CI-green and awaiting merge to `main`.
- Render production deployment of the merged commit and canonical-host live smoke checks are pending.
- Metricool holds six seasonal Threads drafts; all are `draft=true`, `autoPublish=false`. Six original 1080×1350 JPEG event cards are exported in `snoozer_seasonal_worlds_social_assets.zip`; they are not yet attached to the drafts or hosted publicly, and no seasonal post has been published.
