# Profile cosmetics

**Status:** The existing ownership/equipment system is in production. Seasonal collectible additions are under development on `feature/seasonal-worlds-3-implementation`; do not treat the new seasonal items as available in production until their migrations and release are evidenced in `docs/PROGRESS.md`.

## Purpose

Profile cosmetics let an account equip cosmetic collectibles it already owns on each of its Snoozer profiles. These are visual treatments only. They do not grant subscriptions, account permissions, trust badges, achievement progress or moderation privileges.

The system is intentionally separate from the editable profile appearance JSON. An equipment change does not increment a profile content revision or overwrite a creator's theme, frame settings, custom CSS tokens, media references or other Studio settings.

## Ownership and catalogue

The existing `snoozer.achievement_awards` ledger remains the ownership source of truth. The equipment layer maps account-owned collectibles to six fixed visual slots:

| Slot | Purpose |
| --- | --- |
| Avatar | Avatar frame or halo |
| Border | Profile frame |
| Name | Nameplate treatment |
| Background | Profile surface treatment |
| Links | Social and text link treatment |
| Glow | Profile-wide effect |

A profile can equip one item per slot. A collectible is account-owned, so it can be equipped on any profile the same account owns. The visual slot and effect variant are defined by the private, seeded `snoozer.profile_cosmetic_catalog` table, not user-submitted CSS or arbitrary HTML.

The original catalogue includes Rich, Vampire, Ghost, Fairy, Mysterious and Lucky Number. Seventeen further general-purpose draft designs (Obsidian, Aurora, Royal, Ember, Nebula, Prism, Midnight, Void, Neon, Gold, Frost, Cyber, Stardust, Pulse and Ethereal families) remain subject to the existing shop listing controls.

## Studio workflow

Open **Studio → Build → Profile Cosmetics**. Select one of the account's profiles, then equip or remove any item shown as owned. Unowned items link to the existing Cosmetic Shop. The shop continues to use its existing one-time GBP price mappings, purchase consent, Stripe Checkout and verified webhook receipt path.

The Studio page uses the standard verified-account guard. When an account has a verified TOTP authenticator, the account guard requires an AAL2 session. The equipment RPC independently verifies the current actor, confirms ownership of the target profile, and checks that the cosmetic still has an active account-level award before equipping it.

## Database and API boundaries

The `snoozer.profile_cosmetic_equipment` table stores only profile, owner, cosmetic slug, slot and timestamps. RLS is enabled and direct access is revoked from `public`, `anon`, `authenticated` and `service_role`. All operations are through fixed-search-path security-definer RPCs:

- `get_my_profile_cosmetic_inventory(p_profile)` returns the authenticated owner's catalogue, ownership and equipped state for one of their profiles.
- `set_profile_cosmetic_equipped(p_profile,p_slug,p_equipped)` equips or removes one owned cosmetic. A unique profile/slot constraint prevents two cosmetics occupying the same slot.
- `get_published_profile_cosmetics(p_username)` returns only equipped effects for a published profile, and only while the corresponding account-level award remains active. It is the only read granted to `anon`.

If a cosmetic award is revoked after a verified refund, dispute or fraud hold, the public read immediately stops returning that cosmetic. The equipment record does not become a new source of ownership.

## Storefront and Owner operations

The Studio shop uses the verified account guard and retains the catalogue and approved GBP price information even when the server-only Checkout gate is off. Checkout remains unavailable unless the Owner-approved database policy, tax/legal review fields, LIVE Stripe configuration, Zoho purchase-confirmation email readiness and the two dedicated server release flags are all satisfied.

The storefront includes All, Collectibles, Seasonal, Avatar Frames, Backgrounds, Name Effects, Profile Effects and Owned filters, search across name/description/rarity/family, and sorting by featured order, name, price or rarity. Purchased collectibles link into the profile equipment page.

The Owner page at `/owner/achievements/shop` is AAL2-gated and manages the current cosmetic collectible catalogue, LIVE Stripe Price mappings, listing state and shop policy. The Owner Financial Centre at `/owner/revenue` reports cosmetic sales separately from recurring subscription MRR, with per-item verified/active purchase counts and refunded/disputed/fraud-hold counts. Active gross is not net payout, profit or tax-adjusted revenue. The protected CSV export includes per-item aggregates and no buyer identifiers.

## Seasonal collection addition — branch only

The Seasonal Worlds 3.0 branch adds 36 first-release visuals: six items for each of New Year's, Valentine's, Halloween, Thanksgiving, Snoozer Anniversary and Christmas. Each event has a frame, avatar treatment, name treatment, background treatment, link treatment and glow.

The branch extends the allowlisted profile cosmetic slugs/variants and the private catalog constraint. It does not change the six permitted equipment slots, the per-profile one-item-per-slot rule or the account award ownership model. The 36 items are seeded with seasonal release metadata and added to the seasonal shop filter/archive.

**All 36 new entries are unpriced and unlisted by default.** The catalogue migration does not create awards, Stripe Products, Stripe Prices or price mappings. A new seasonal item cannot be purchased until an Owner has verified its separate LIVE GBP one-time Price/Product metadata, explicitly completed the established tax/legal review and enabled it through the existing Owner shop controls. No existing Stripe Products, Prices, recurring subscriptions, payment methods, webhooks or customer entitlements are modified by the seasonal catalogue addition.

## Dispute resolution

A Stripe dispute that is currently `won` means Snoozer has won the merchant dispute. The webhook re-reads the current live Dispute and Charge/PaymentIntent, requires a successful GBP payment with no refund, and calls the service-role-only reinstatement RPC. The purchase becomes `reinstated`, its hold row records the resolution event, and only the award linked to that exact purchase can be restored. Manual Owner revocations and awards from a later repurchase are not overwritten. A later refund or fraud event re-applies a hold.

Owner Financial Centre and CSV reporting distinguish reinstated payments from open disputes, refunds and fraud holds. A reinstated payment contributes to retained cosmetic gross, but is shown separately in the purchase-state count.
