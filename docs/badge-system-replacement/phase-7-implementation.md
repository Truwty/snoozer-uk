# Badge system replacement — Phase 7 implementation

**Date:** 1 December 2026  
**Status:** Implemented in source on the dedicated feature branch; checkout remains disabled  
**Branch:** `feature/badge-system-replacement`  
**Scope:** Cosmetic-only, one-time badge storefront with Owner-managed Stripe offers and verified payment reconciliation.

## 1. Product boundary

The shop is restricted to catalogue rows where `is_shop_item = true`, `award_mode = 'cosmetic'` and the catalogue entry is enabled. Only account-scoped cosmetics are listed. The storefront never sells or unlocks Owner, Staff, Verified, Founder, contribution, event, trust or measured-performance achievements.

No price has been invented or assigned. No live Stripe Product or Price has been created or changed as part of this branch work.

## 2. Studio storefront

- New authenticated route: `/studio/shop`, linked from Studio → Grow → Cosmetic Shop.
- The page reads the signed-in account's cosmetic catalogue through `public.get_my_achievement_shop_catalogue()`.
- Owned items show the account's ownership state; unavailable items show as coming soon.
- Prices and purchase controls are hidden unless the database shop policy and the separate server-only shop release configuration are both enabled.
- Returning from Stripe is only a processing state. The page does not grant ownership or trust the success URL.

## 3. Owner configuration

Owner Control Centre → Recognition → Badge shop (`/owner/achievements/shop`) provides a separate AAL2-protected console.

The Owner must first create a dedicated live Stripe Product and one-time GBP Price. The Product must carry:

- `snoozer_badge_shop=true`
- `snoozer_achievement_slug=<exact cosmetic slug>`

The Owner Price action reads the live Stripe Account, Price and Product back before saving their mapping. It checks that the Price is active, live, one-time, GBP, within the configured bounds and has explicit tax behaviour. Price mapping, item listing and policy changes each require a reason and write an Owner audit event. Retrying the same verified Price mapping is safe; a Stripe Price ID cannot be reassigned to a different cosmetic.

The database policy defaults to checkout disabled, tax review incomplete, legal review incomplete and automatic tax off. It cannot enable checkout without completed tax/legal review and at least one priced, listed cosmetic.

## 4. Payment verification

The server-only shop service reuses Snoozer's existing live Stripe account and signed webhook. It does not create Stripe Connect accounts or modify the existing Premium Products, Price IDs, subscriptions, customer entitlements or billing portal.

Checkout uses `mode = payment` and an idempotency key tied to the private purchase attempt. The server verifies the Stripe Price/Product metadata, binds the live Checkout Session to the buyer and purchase attempt, and validates the redirect host.

The webhook grants the cosmetic achievement only after it reads back and verifies:

- a live, completed, paid, one-time GBP Checkout Session for the expected account and purchase metadata;
- the matching successful live PaymentIntent and metadata;
- exactly one Checkout line item, quantity one, matching currency and total;
- the immutable server-side purchase attempt, mapped Stripe Price/Product, slug and amount.

The completion RPC is service-role-only and idempotent. The award ledger records the source as `shop`; the existing Phase 6 achievement trigger creates a generic account notification. The return URL alone cannot grant ownership.

Verified Stripe refund, dispute and early-fraud-warning events place the matching purchase on hold and revoke its cosmetic award. The risk path binds the signed PaymentIntent metadata to a pending purchase, so a risk event delivered before `checkout.session.completed` still blocks the later completion handler from granting an award. The optional email outbox uses the existing generic notification path. No mail credentials or delivery configuration were changed.

## 5. Release gates and operator configuration

The new migration is `20261201190000_achievement_cosmetic_shop.sql`. It creates RLS-protected policy, Price, purchase and payment-hold tables; direct API-role table access remains revoked. The service-only checkout and webhook functions are granted to `service_role`, while the Owner configuration functions call `snoozer.admin_actor(true)`.

In addition to the database policy, live shop server configuration requires both:

- `SNOOZER_ACHIEVEMENT_SHOP_LIVE_ENABLED=true`
- `SNOOZER_ACHIEVEMENT_SHOP_LEGAL_CONFIRMED=true`

The existing live Stripe API/account/webhook configuration must also be valid. Keep these two shop flags unset/false until an approved offer, tax treatment, legal wording, webhook scope and controlled payment/refund smoke tests have been reviewed. Automatic tax is an Owner policy choice and must match the Stripe configuration.

The Owner UI can prepare offer mappings before the shop environment gates are enabled. This does not enable Checkout. There are currently no approved Stripe Price mappings, no listed items, and the database policy remains disabled by default.

## 6. Verification

Added `tests/achievement-shop.test.ts` for cosmetic-only catalogue rules, default-off release gates, RLS and grants, GBP/one-time price verification, exact Stripe Product metadata, verified account and service-role boundaries, idempotent purchase reconciliation, refund/dispute/fraud holds, AAL2 Owner administration, the storefront's hidden-price gate and separation from Premium subscriptions. The Studio navigation tests also cover the new route.

**Execution status:** the new test sources have not been executed. TypeScript, lint, production build and SQL migration execution have not been run in this work session. No live payment or refund smoke test has been performed. Source presence does not establish hosted acceptance.

## 7. Release boundary

All Phase 7 changes are committed only to `feature/badge-system-replacement`. The migration is staged in GitHub and has **not** been applied to any Supabase environment. No live Stripe Products, Prices, Checkout sessions, purchases or refunds were created. No production Supabase data was written, no merge to `main` or pull request was created, and no Render deployment was triggered.
