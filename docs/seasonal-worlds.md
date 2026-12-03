# Snoozer Seasonal Worlds 3.0

**Status:** In progress on `feature/seasonal-worlds-3-implementation`. This document records shipped-to-branch work only; it is not a production release declaration.

## Product objective

Six annual event worlds transform Snoozer's own site styling and provide a foundation for event-specific cosmetics, collections, rewards, promotions and campaigns. The seasonal implementation extends the existing profile cosmetics and achievement systems. It does not create an alternative customer inventory, payment path or owner-permission model.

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

The New Year's event is assigned to the year in which it starts. Its event-year 2026 window is 28 December 2026–5 January 2027. Thanksgiving is calculated from the fourth Thursday, not a fixed day-of-month. The Thanksgiving window is the seven calendar days Monday to Sunday.

The event calculator uses `Intl.DateTimeFormat` with an explicit `Europe/London` timezone. It does not rely on the Render process timezone or the visitor's device timezone. This keeps the published event schedule consistent during British Summer Time changes.

## Host and creator-brand boundary

The global seasonal site theme is applied only to the configured canonical Snoozer hostname and its `www` alias. Localhost is permitted in development. Render aliases, preview hosts and creator-owned custom domains are excluded. Creator domains must continue to render the creator's saved profile theme and branding.

The event announcement strip is server-rendered on Snoozer-owned pages during an active event. A small client-side boundary check refreshes the server-rendered root after the active event ID changes; it does not poll a provider or database. It checks once per minute and refreshes only when the London-local event actually changes.

## Current branch implementation

| Capability | State in this branch |
| --- | --- |
| Six-event calendar and date calculations | Implemented |
| Thanksgiving fourth-Thursday calculation | Implemented |
| Anniversary centred on 12 November | Implemented |
| London-time inclusive start/end boundaries | Implemented |
| Six independent site token palettes | Implemented |
| Root layout theme application | Implemented |
| Creator custom-domain exclusion | Implemented |
| Event announcement strip | Implemented |
| `/events` annual calendar | Implemented |
| Date and host unit tests | Added; CI evidence pending |
| Database-backed Owner overrides | Not yet implemented |
| Seasonal asset library and page-specific artwork | Not yet implemented |
| Cosmetic products and collection archive | Not yet implemented |
| Storefront and promotions | Not yet implemented |
| Challenges, points and rewards | Not yet implemented |
| Owner Seasonal Worlds workspace | Not yet implemented |
| Discord/Yapper and marketing automation | Not yet implemented |

## Existing system reuse and safeguards

- Profile cosmetic ownership continues to use `snoozer.achievement_awards` and `snoozer.profile_cosmetic_equipment`.
- The existing achievement catalogue remains the catalogue for cosmetic collectibles and event awards.
- Existing `profile_cosmetic_catalog` and public-profile cosmetic RPCs remain the rendering boundary.
- Owner mutations must continue through `requireOwner()`, the existing Owner registry check, database-side AAL2 checks and `snoozer.admin_audit_events`.
- Existing Plus, Pro and Studio subscriptions, all current LIVE Stripe Prices, customer records, webhooks and entitlements must remain unchanged.
- New paid cosmetic listings remain unavailable until a dedicated LIVE Price mapping, product metadata validation, explicit tax treatment and the existing Owner/legal release controls are satisfied.
- No new paid subscription promotion should be activated until its Stripe, tax, legal and checkout behaviour has been separately verified.
- Seasonal designs must use allowlisted configuration. Do not introduce user-supplied CSS, HTML or JavaScript.

## GTM prerequisite

The supplied GTM container `GTM-TXJN3PVD` was already present in the global layout and deployed on the production Render service before this seasonal branch began. The current consent-gated implementation remains the only GTM loader. It continues to require explicit optional-analytics consent and blocks creator custom domains, Do Not Track and Global Privacy Control signals.

## Performance and accessibility requirements

- Use the existing global design tokens; profile-owned theme settings remain separate.
- Seasonal motion is optional and must respect `prefers-reduced-motion`.
- Avoid continuous heavy particle effects, large background video and excessive blur filters.
- Keep contrast, focus visibility, keyboard navigation and responsive layouts intact.
- Do not make any core profile, Studio, Owner, account or checkout action depend on seasonal assets or third-party analytics.
