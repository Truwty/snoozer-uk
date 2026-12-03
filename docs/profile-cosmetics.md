# Profile cosmetics

**Status:** Implementation is being released through the dedicated `feature/cosmetics-shop-launch` branch. Do not treat this guide as proof of production deployment until `docs/PROGRESS.md` records the live merge and migration.

## Purpose

Profile cosmetics let an account equip cosmetic collectibles it already owns on each of its Snoozer profiles. These are visual treatments only. They do not grant subscriptions, account permissions, trust badges, achievement progress or moderation privileges.

The system is intentionally separate from the editable profile appearance JSON. An equipment change does not increment a profile content revision or overwrite a creator's theme, frame settings, custom CSS tokens, media references or other Studio settings.

## Ownership and catalogue

The existing `snoozer.achievement_awards` ledger remains the ownership source of truth. The equipment layer maps six existing cosmetic-only shop collectibles to fixed visual slots:

| Collectible | Visual slot | Applied effect |
| --- | --- | --- |
| Rich | Profile border | Muted gold edge and shadow |
| Vampire | Avatar treatment | Crimson avatar halo |
| Ghost | Background treatment | Desaturated, misted background layer |
| Fairy | Name effect | Soft lilac/teal title glow |
| Mysterious | Link treatment | Muted depth around social and text links |
| Lucky Number | Profile glow | Restrained emerald profile halo |

A profile can equip one item per slot. A collectible is account-owned, so it can be equipped on any profile the same account owns. The visual slot and effect variant are defined by the private, seeded `snoozer.profile_cosmetic_catalog` table, not user-submitted CSS or arbitrary HTML.

## Studio workflow

Open **Studio → Build → Profile Cosmetics**. Select one of the account's profiles, then equip or remove any item shown as owned. Unowned items link to the existing Cosmetic Shop. The shop continues to use its existing one-time GBP price mappings, purchase consent, Stripe Checkout and verified webhook receipt path.

The Studio page uses the standard verified-account guard. When an account has a verified TOTP authenticator, the account guard requires an AAL2 session. The equipment RPC independently verifies the current actor, confirms ownership of the target profile, and checks that the cosmetic still has an active account-level award before equipping it.

## Database and API boundaries

The `snoozer.profile_cosmetic_equipment` table stores only profile, owner, cosmetic slug, slot and timestamps. RLS is enabled and direct access is revoked from `public`, `anon`, `authenticated` and `service_role`. All operations are through fixed-search-path security-definer RPCs:

- `get_my_profile_cosmetic_inventory(p_profile)` returns the authenticated owner's catalogue, ownership and equipped state for one of their profiles.
- `set_profile_cosmetic_equipped(p_profile,p_slug,p_equipped)` equips or removes one owned cosmetic. A unique profile/slot constraint prevents two cosmetics occupying the same slot.
- `get_published_profile_cosmetics(p_username)` returns only equipped effects for a published profile, and only while the corresponding account-level award remains active. It is the only read granted to `anon`.

If a cosmetic award is revoked after a verified refund, dispute or fraud hold, the public read immediately stops returning that cosmetic. The equipment record does not become a new source of ownership.

## Release and regression safeguards

This feature does not create or modify Stripe Products, Prices, Checkout configuration, webhook secrets, Premium subscription products, subscriptions, customer records, subscription entitlements or plan limits. The six existing cosmetic Price/Product mappings are left unchanged.

Tests cover private table grants, verified profile ownership, active award checks, one-per-slot enforcement, public published-profile filtering, Studio navigation and public rendering. Full CI, disposable-Supabase migration application, production migration application and a live Render deployment must be recorded in `docs/PROGRESS.md` after release.


## Storefront and Owner operations

The Studio shop uses the verified account guard and retains the catalogue and approved GBP price information even when the server-only Checkout gate is off. Checkout remains unavailable unless the Owner-approved database policy, tax/legal review fields, LIVE Stripe configuration, Zoho purchase-confirmation email readiness and the two dedicated server release flags are all satisfied.

The storefront includes All, Collectibles, Avatar Frames, Backgrounds, Name Effects, Profile Effects and Owned filters, search across name/description/rarity/family, and sorting by featured order, name, price or rarity. A purchased collectible links directly to the profile equipment page so the account can equip it without re-buying.

The Owner page at `/owner/achievements/shop` is AAL2-gated and manages the current cosmetic collectible catalogue, LIVE Stripe Price mappings, listing state and shop policy. The Owner Financial Centre at `/owner/revenue` reports cosmetic sales separately from recurring subscription MRR, with per-item verified/active purchase counts and refunded/disputed/fraud-hold counts. Active gross is not net payout, profit or tax-adjusted revenue. The protected CSV export includes the same per-item aggregates and does not export buyer identifiers.

## Additional catalogue families

The source and private catalogue also contain 17 draft designs across the five approved families. They are returned in the Studio collection and shown in the shop as coming soon until an Owner has verified a dedicated LIVE one-time GBP Price and listed the item.

| Family | Draft designs | Equip slot |
| --- | --- | --- |
| Static frames | Obsidian, Aurora, Royal, Ember | Profile border |
| Animated frames | Nebula, Prism | Profile border |
| Backgrounds | Midnight, Aurora, Ember, Void | Background treatment |
| Name effects | Neon, Gold, Frost, Cyber | Name effect |
| Profile effects | Stardust, Pulse, Ethereal | Profile glow |

The Nebula, Prism and Pulse treatments animate only when the visitor has not requested reduced motion. None of these 17 draft rows has a Stripe Price mapping or is enabled for sale. Do not list one until Stripe has a separate active live one-time Price, its Product metadata matches the exact slug, its explicit tax behaviour is reviewed, and the Owner listing action records approval. The six original collectible Price mappings are unchanged.

## Dispute resolution

A Stripe dispute that is currently `won` means Snoozer has won the merchant dispute. The webhook re-reads the current live Dispute and Charge/PaymentIntent, requires a successful GBP payment with no refund, and calls the service-role-only reinstatement RPC. The purchase becomes `reinstated`, its hold row records the resolution event, and only the award linked to that exact purchase can be restored. Manual Owner revocations and awards from a later repurchase are not overwritten. A later refund or fraud event re-applies a hold.

Owner Financial Centre and CSV reporting distinguish reinstated payments from open disputes, refunds and fraud holds. A reinstated payment contributes to retained cosmetic gross, but is shown separately in the purchase-state count.
