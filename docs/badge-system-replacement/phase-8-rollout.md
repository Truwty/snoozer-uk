# Badge system replacement — Phase 8 production rollout

**Date:** 1 December 2026  
**Branch:** `feature/badge-system-replacement`  
**Scope:** Release coordination for Phases 1–7, production schema cutover, and the first cosmetic-shop offer set.

## 1. Launch catalogue and proposed prices

The first shop release is deliberately small. It uses six account-scoped cosmetics already seeded in the replacement catalogue. All offers are one-time GBP purchases; no subscription entitlement is involved.

| Cosmetic | Catalogue rarity | Proposed price |
|---|---:|---:|
| Ghost | Uncommon | £0.99 |
| Lucky Number | Uncommon | £0.99 |
| Rich | Rare | £1.49 |
| Fairy | Rare | £1.49 |
| Mysterious | Epic | £1.99 |
| Vampire | Epic | £1.99 |

The three price points are a conversion hypothesis, not measured A/B-test results: a sub-£1 entry point, a mid-tier collectible, and a higher-rarity collectible. The remaining cosmetics (Lover, Trader and Angel Number) are held back for a later catalogue refresh so the initial offer stays focused. These prices are recommendations only until tax treatment and Stripe configuration are approved.

No live Stripe products or prices are created by this document. Each future Stripe Product must carry `snoozer_badge_shop=true` and the exact `snoozer_achievement_slug` metadata. Each future Price must be one-time, GBP and explicitly configured for tax behaviour before it can be mapped.

## 2. Purchase boundary

Only the six listed cosmetic collectibles may become purchasable. Owner, Staff, Appreciated, Verified, Founder, contribution, event, community recognition, trust, and measured achievements remain non-purchasable. The shop must never create Premium, Plus, Pro or Studio subscription entitlements.

The database policy and server environment gates remain default-off until tax/legal review, offer mapping, signed-webhook verification and controlled payment/refund smoke tests are complete. Do not set `SNOOZER_ACHIEVEMENT_SHOP_LEGAL_CONFIRMED=true` merely to bypass an unresolved review.

## 3. Tax and legal preflight

The live Snoozer Stripe account was inspected on 1 December 2026:
- Stripe Tax Settings report `active`.
- The live Tax Registrations endpoint returned an empty registration list.
- Tax threshold monitoring returned no jurisdiction results and `computed_at=null`, so there is no freshness-backed tax-threshold assessment in Stripe.

HMRC guidance says UK businesses supplying digital services to EU consumers may need a Non-Union VAT MOSS registration in an EU member state or local VAT registrations. The UK domestic VAT threshold alone does not establish permission to sell these digital goods worldwide without tax collection. Before checkout is enabled, the operator must confirm the supply classification, jurisdictions served, registrations and tax behaviour with a qualified tax adviser, then configure actual registrations in Stripe Tax. No registration may be invented or added on the operator's behalf.

Until that review is complete:
- Keep the database checkout, tax-review and legal-review policy flags false.
- Keep `SNOOZER_ACHIEVEMENT_SHOP_LEGAL_CONFIRMED` unset.
- Do not create live Stripe Products/Prices with guessed tax codes or `inclusive`/`exclusive` treatment.
- Do not claim the storefront is accepting payments.

## 4. Production migration order

Apply the six migrations in timestamp order after the new application version is live:
1. `20261201090000_retire_legacy_badges_and_custom_badges.sql`
2. `20261201110000_achievement_engine_and_catalogue.sql`
3. `20261201130000_achievement_holder_stats.sql`
4. `20261201150000_owner_achievement_admin.sql`
5. `20261201170000_achievement_notifications.sql`
6. `20261201190000_achievement_cosmetic_shop.sql`

The legacy official awards are archived by the achievement-engine migration rather than automatically re-awarded. The production preflight on 1 December 2026 found 155 legacy award rows, 123 legacy catalogue rows, zero custom-badge rows, seven verified accounts and eight profiles. The retired custom-badge feature has no production rows or Storage objects to preserve. The SQL migration removes the legacy tables and quota, but leaves the empty private `custom-badges` bucket in place because Supabase Storage metadata must be deleted through the Storage API, not direct SQL. Remove that empty bucket through the Storage API as a separate post-release cleanup.

## 5. Release and verification

- Validate the pull request's latest-head CI before merging.
- Merge the feature branch to `main`; the existing Snoozer Render web service deploys automatically from `main`.
- Verify the exact Render deploy reaches `live` and the deployed site responds.
- Apply migrations in the order above and verify each version appears in production migration history.
- Run Supabase security/performance/health issue checks after the DDL.
- Verify the new profile projection, Studio achievements, aggregate holder percentages, Owner award controls and generic account notifications.
- Verify the cosmetic shop stays unavailable while its release gates are false.
- Do not run a live purchase/refund smoke test until the tax/legal decision, Stripe price mapping and operator-approved test plan are ready.

## 6. Release state

This document records the selected initial cosmetics and prices. It does not mark tax/legal approval, live Stripe offer creation, checkout activation or successful payment testing as complete. Report each of those states separately.
