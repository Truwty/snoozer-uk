# Snoozer Seasonal Worlds 3.0

**Status:** Implementation in progress on `feature/seasonal-worlds-3-implementation`. The feature branch is not merged or deployed. Supabase migrations are not yet applied to production.

## Product objective

Six annual event worlds transform Snoozer's own site styling and provide a foundation for event-specific cosmetics, collections, rewards, promotions and campaigns. The implementation extends the existing profile cosmetics, achievement, Owner, Stripe and marketing systems rather than creating competing sources of truth.

## Canonical event calendar

All activation dates are inclusive and evaluated using the `Europe/London` calendar day.

| Event | Annual window |
| --- | --- |
| New Year's | 28 December through 5 January of the following year |
| Valentine's | 12–16 February |
| Halloween | 25 October–1 November |
| Thanksgiving | Monday–Sunday containing the fourth Thursday in November (the US Thanksgiving date) |
| Snoozer Anniversary | 9–15 November, centred on 12 November |
| Christmas | 5–27 December |

The New Year's event is assigned to the year in which it starts. Thanksgiving is calculated from the fourth Thursday, not a fixed day-of-month. The Thanksgiving window is seven calendar days, Monday to Sunday. Anniversary uses a seven-day inclusive window centred on 12 November.

## Host and creator-brand boundary

The global seasonal site theme is applied only to the configured canonical Snoozer hostname and its `www` alias. Localhost is permitted in development. Render aliases, preview hosts and creator-owned custom domains are excluded. Creator domains must continue to render the creator's saved profile theme, backgrounds and branding.

The server determines the theme from the London-local date. A small client-side boundary check refreshes the server-rendered root after the active event ID changes. It does not poll a provider or database; it checks once per minute and calls `router.refresh()` only when the event actually changes.

## Calendar override management

Default dates are source-controlled. Owner-managed annual overrides are stored in `snoozer.seasonal_event_overrides`, with a unique event/year key. A narrow public RPC exposes only the event identifier, year, enabled state and effective start/end dates. Direct table access is revoked from all API roles and RLS is enabled.

Owner reads use the existing Owner security model. Set/reset actions require the existing database-side `snoozer.admin_actor(true)` AAL2 check and write before/after values to `snoozer.admin_audit_events`. The Owner page is `/owner/seasonal-worlds`. It supports per-year date changes, pause/resume, reset to source defaults and a mandatory audit reason.

A missing/unavailable override response falls back to the source-controlled default calendar. No paid Render cron or separate hosting service is required for date activation; each server request resolves the correct event, and the client refreshes at date boundaries.

## Themes and pages implemented in the branch

- Six independent seasonal palettes and global semantic/legacy token bridges.
- Global seasonal announcement strip.
- Automatic root theme selection on Snoozer's canonical site.
- Responsive `/events` annual event calendar.
- Creator custom-domain exclusion.
- Reduced-motion handling and basic focus/input/button token overrides.
- Owner calendar control screen, protected using the existing Owner shell, AAL2 actions and audit trail.

The token system is a foundation, not proof that every application surface has completed its seasonal art direction. Homepage hero artwork, decorative effects, bespoke page-level layouts, full seasonal assets and final visual QA remain outstanding.

## Initial seasonal cosmetics

The first seasonal collectible release seeds six catalogue-only cosmetics per event (36 total) into the existing `snoozer.achievement_catalog` and `snoozer.profile_cosmetic_catalog` systems.

Each event's six visual slots are:
- Profile border/frame.
- Avatar treatment.
- Name effect.
- Background treatment.
- Link treatment.
- Profile glow.

Ownership continues to be recorded only in `snoozer.achievement_awards`. Equipped profile cosmetics continue through `snoozer.profile_cosmetic_equipment` and the existing verified ownership RPC. No awards are granted by the catalogue migration.

All 36 items are deliberately `shop_enabled=false`; no Stripe Product or Price is created; no price mapping is inserted; no customer is charged. The new seasonal family is a filter in the existing Studio cosmetic shop, but cannot be purchased until it has an approved LIVE one-time GBP Price, exact Product metadata, the Owner price/listing workflow, and the established tax/legal/checkout release gates.

## Permanent collection archive

The public `/collections` page displays seasonal catalogue entries grouped by event and release year. Its read-only RPC returns catalogue information only, not customer ownership or inventory. The archive remains informative when a product is unlisted or an event has ended. It does not automatically make archived products purchasable.

## Existing system reuse and safeguards

- Profile cosmetic ownership continues to use `snoozer.achievement_awards` and `snoozer.profile_cosmetic_equipment`.
- The existing achievement catalogue remains the catalogue for cosmetic collectibles and event awards.
- Existing `profile_cosmetic_catalog` and public-profile cosmetic RPCs remain the rendering boundary.
- Owner mutations use `requireOwner()`, the existing Owner registry check, database-side AAL2 checks and `snoozer.admin_audit_events`.
- Existing Plus, Pro and Studio subscriptions, all current LIVE Stripe Prices, customer records, webhooks and account entitlements must remain unchanged.
- New paid cosmetic listings remain unavailable until a dedicated LIVE Price mapping, exact product metadata validation, explicit tax treatment and existing Owner/legal release controls are satisfied.
- No new subscription price or subscription promotion is activated by the seasonal implementation.
- No user-supplied CSS, HTML or JavaScript is accepted.

## Google tracking prerequisite

The supplied GTM container `GTM-TXJN3PVD` was already present in the global layout and deployed on the production Render service before this seasonal branch began. The existing consent-gated loader is the only GTM loader. It continues to require explicit optional-analytics consent and blocks creator custom domains, Do Not Track and Global Privacy Control signals. The seasonal branch preserves it; it must not add a second loader.

## Remaining approved implementation

- Complete all six visual art directions with purpose-made seasonal artwork and page-level component styling.
- Complete the full seasonal cosmetic product artwork and preview experience.
- Add challenge, reward, claim, points and community event systems with idempotent server validation.
- Add the remaining promotion management and reporting, without activating a discount or changing any LIVE Stripe price before independent tax/legal/financial verification.
- Complete Owner event, cosmetic, reward and promotion management.
- Prepare six Canva creative packages and Metricool campaign drafts for review. No public post is considered published until explicitly approved.
- Integrate Discord/Yapper announcements through existing bot controls without making core website behaviour depend on either integration.
- Full security, payment, database, mobile, accessibility, visual regression, production migration, merge and Render deployment evidence.

## Performance and accessibility

- Use global seasonal tokens; profile-owned theme settings remain separate.
- Seasonal motion is optional and respects `prefers-reduced-motion`.
- Avoid continuous heavy particle effects, large background video and excessive blur filters.
- Keep contrast, focus visibility, keyboard navigation and responsive layouts intact.
- No core profile, Studio, Owner, account or checkout action depends on seasonal assets or third-party analytics.
