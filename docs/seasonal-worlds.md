# Snoozer Seasonal Worlds 3.0

**Status:** In progress on `feature/seasonal-worlds-3-implementation`. This document records branch implementation only; it is not a production release declaration.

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

The New Year's event is assigned to the year in which it starts. Thanksgiving is calculated from the fourth Thursday, not a fixed day-of-month. The Thanksgiving window is seven calendar days, Monday to Sunday.

## Host and creator-brand boundary

The global seasonal site theme is applied only to the configured canonical Snoozer hostname and its `www` alias. Localhost is permitted in development. Render aliases, preview hosts and creator-owned custom domains are excluded. Creator domains must continue to render the creator's saved profile theme and branding.

A small client-side boundary check refreshes the server-rendered root after the active event ID changes. It does not poll a provider or database; it checks once per minute and calls `router.refresh()` only when the event actually changes.

## Calendar override management

The defaults above are source-controlled. Owner-managed annual overrides are held in `snoozer.seasonal_event_overrides`, with a unique event/year key. A narrow public RPC exposes only the event identifier, year, enabled state and effective start/end dates. Direct table access is revoked from all API roles and RLS is enabled.

Owner reads use the existing Owner security model. Set/reset actions require the existing database-side `snoozer.admin_actor(true)` AAL2 check and write before/after values to `snoozer.admin_audit_events`. The admin UI never writes directly to the table.

A missing/unavailable override response falls back to the source-controlled default calendar. No cache or cron service is required for date activation; a server request resolves today's active event from its configured London date. The application already has its normal platform health/maintenance read path.

## Current implementation

| Capability | State in branch |
| --- | --- |
| Six-event calendar and date calculations | Implemented |
| Thanksgiving fourth-Thursday calculation | Implemented |
| Anniversary centred on 12 November | Implemented |
| London-time inclusive boundaries | Implemented |
| Six independent site token palettes | Implemented |
| Root layout theme application | Implemented |
| Creator custom-domain exclusion | Implemented |
| Event announcement strip | Implemented |
| `/events` annual calendar | Implemented |
| Unit tests for dates and hosts | Added |
| Owner-managed calendar override migration/RPC | Added; disposable CI/production verification pending |
| Owner calendar interface | In progress |
| Seasonal asset library and page-specific artwork | Not yet implemented |
| Cosmetic products and archive | Not yet implemented |
| Storefront and promotions | Not yet implemented |
| Challenges, points and rewards | Not yet implemented |
| Discord/Yapper and marketing automation | Not yet implemented |

## Existing system reuse and safeguards

- Profile cosmetic ownership continues to use `snoozer.achievement_awards` and `snoozer.profile_cosmetic_equipment`.
- The existing achievement catalogue remains the catalogue for cosmetic collectibles and event awards.
- Existing `profile_cosmetic_catalog` and public-profile cosmetic RPCs remain the rendering boundary.
- Owner mutations must continue through `requireOwner()`, the existing Owner registry check, database-side AAL2 checks and `snoozer.admin_audit_events`.
- Existing Plus, Pro and Studio subscriptions, all current LIVE Stripe Prices, customer records, webhooks and account entitlements must remain unchanged.
- New paid cosmetic listings remain unavailable until a dedicated LIVE Price mapping, product metadata validation, explicit tax treatment and existing Owner/legal release controls are satisfied.
- No new paid subscription promotion is activated until its Stripe, tax, legal and checkout behaviour has been separately verified.
- No user-supplied CSS, HTML or JavaScript is accepted.

## GTM prerequisite

The supplied GTM container `GTM-TXJN3PVD` was already present in the global layout and deployed on the production Render service before this seasonal branch began. The current consent-gated implementation remains the only GTM loader. It continues to require explicit optional-analytics consent and blocks creator custom domains, Do Not Track and Global Privacy Control signals.

## Performance and accessibility

- Use global seasonal tokens; profile-owned theme settings remain separate.
- Seasonal motion is optional and respects `prefers-reduced-motion`.
- Avoid continuous heavy particle effects, large background video and excessive blur filters.
- Keep contrast, focus visibility, keyboard navigation and responsive layouts intact.
- No core profile, Studio, Owner, account or checkout action depends on seasonal assets or third-party analytics.
