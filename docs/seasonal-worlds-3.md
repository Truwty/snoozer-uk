# Snoozer Seasonal Worlds 3.0

**Status:** Implementation in progress  
**Feature branch:** `feature/seasonal-worlds-3`  
**Canonical timezone:** `Europe/London`

## Release boundaries

The seasonal feature extends the existing Next.js design-token system, Supabase schema in the private `snoozer` schema, account-level achievement/cosmetic ownership ledger, Studio cosmetic equipment, existing cosmetic storefront, Stripe purchase flow and AAL2-protected Owner Control Centre.

It must not create a second customer inventory, a second cosmetic checkout, a new payment processor, a second theme engine or an alternate Owner authorization path.

## Event calendar

All windows are inclusive London-local calendar dates:

| Event | Window |
| --- | --- |
| New Year's | 28 December–5 January (event year is the January year) |
| Valentine's | 12–16 February |
| Halloween | 25 October–1 November |
| Thanksgiving | Monday through Sunday surrounding the fourth Thursday in November |
| Snoozer Anniversary | 9–15 November, centred on 12 November |
| Christmas | 5–27 December |

The Thanksgiving window is seven days inclusive: three days before Thanksgiving Day, the fourth Thursday, and three days after. Anniversary is likewise seven days inclusive. The scheduler is not the source of truth: each server render resolves the event from the London-local date, so a delayed scheduled job cannot leave the wrong visual theme active.

## Existing architecture discovered

- Root Next.js layout: `src/app/layout.tsx`.
- Global palette: `src/app/tokens.css`, imported by `src/app/styles.css`.
- Shared component layer: `src/app/design-system.css`.
- Existing profile appearance is account-authored and must not be overwritten by a global seasonal event.
- Cosmetic ownership is the existing `snoozer.achievement_awards` ledger.
- Profile equipment is stored in `snoozer.profile_cosmetic_equipment`.
- The cosmetic catalogue maps fixed server-defined variants in `snoozer.profile_cosmetic_catalog`.
- The existing Studio shop uses LIVE one-time GBP Price mappings and the existing verified webhook/purchase flow.
- Existing Plus, Pro and Studio subscriptions are outside the seasonal feature's scope.
- Owner routes use `requireOwner()`; Owner mutations retain the existing AAL2 and audit requirements.
- Production Supabase tables are primarily in the private `snoozer` schema. Listing only `public` tables is incomplete.

## Guardrails

1. Seasonal items remain unlisted and unpriced until a specific product mapping is reviewed and Owner-enabled.
2. A reward claim grants an award through the existing achievement ledger; it does not insert arbitrary inventory rows.
3. Equipping a cosmetic continues to require an active, non-revoked account-level award.
4. Site-wide seasonal styling does not overwrite creator-authored profile themes.
5. Stripe subscription products, recurring Prices, customer records, active subscriptions, webhook secrets and plan entitlements are never changed by the seasonal feature.
6. Every exposed database table has RLS and explicit least-privilege grants; private catalogue and audit data remains inaccessible through direct client table access.
7. Every scheduled or retried operation is idempotent.
8. All decorative effects respect reduced-motion preferences and have mobile-safe fallbacks.
9. GTM remains opt-in, analytics-only and disabled on creator custom domains and staging hosts.
10. A missing seasonal configuration falls back to the standard Snoozer theme.

## Delivery evidence

For every phase, record the source commit, tests, database migration versions, provider state and production verification separately. CI green on a push is not a substitute for the full pull-request test matrix. A Render deployment marked live is not proof that browser-side Tag Assistant, Stripe purchase flows or Discord/Yapper provider actions were exercised.
