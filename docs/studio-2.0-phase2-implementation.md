# Snoozer Studio 2.0 — Phase 2 implementation

**Date:** 30 November 2026  
**Status:** Dashboard and profile-context implementation on the dedicated feature branch  
**Branch:** `feature/snoozer-studio-2.0-phase0`  
**Base:** main at `2ac4b7dddbe8ebcb1bc9bc1fee6332233b40b467`  
**Scope:** creator overview, active-profile context, profile switching, account usage and dashboard regression coverage

## 1. Outcome

Phase 2 replaces the existing account-oriented overview with a creator-focused dashboard while keeping the current server-side data sources and profile ownership model.

It also adds a profile switcher to the shared Studio toolbar. This was possible without a migration because the repository and connected production schema already contain the owner-scoped `public.list_my_profiles()` RPC.

The switcher only offers IDs returned by that RPC. It does not trust arbitrary profile IDs as selectable options. Changing profile keeps the current Studio route, existing query parameters and the current URL hash, and sets the new profile ID in the `profile` query parameter.

## 2. Verified profile-list contract

A read-only inspection of the connected production function definition confirmed:

- Signature: `public.list_my_profiles()`
- Return type: `jsonb`
- Function stability: `STABLE`
- Security mode: `SECURITY DEFINER`
- `search_path`: empty string
- Actor source: `snoozer.verified_user()`
- Result fields: `id`, `username`, `published`
- Ownership filter: `p.owner_id = actor.id`
- Execute privilege: granted to `authenticated`; not executable by `anon`

The repository already calls this RPC on Plan & Usage. The existing database test, “lists stable profile IDs only for the verified owner”, covers anonymous denial, unverified-user denial, owner-specific rows and cross-account isolation.

### Validation in application code

A shared schema was added at `src/lib/studio-profile-list.ts`:

- UUID profile ID;
- canonical profile username;
- boolean published state;
- strict object shape to reject unexpected fields.

The Plan & Usage page now uses this same shared parser rather than maintaining a duplicate local schema.

The Studio layout reads `list_my_profiles()` using the authenticated session client, validates the result, and passes the summaries and default draft profile ID to the sidebar and toolbar. If the optional list read or validation fails, the existing Studio shell remains available and the switcher is omitted.

No owner/profile rows were queried manually during this audit. The function definition and privileges were inspected; the UI calls the existing RPC at runtime for the signed-in owner.

## 3. Profile switcher behaviour

The new `StudioProfileSwitcher`:
- shows the active username in the toolbar;
- displays a selectable list when more than one verified-owner profile exists;
- labels each option as Live or Draft based on the RPC's published flag;
- displays a non-interactive active-profile label for a single-profile account;
- validates that a requested selection is present in the server-provided list before navigating;
- retains the current Studio route, existing query parameters and hash fragment;
- sets the selected profile ID as the sole `profile` query parameter.

The sidebar's public-profile shortcut and the topbar's live-page shortcut now resolve against the selected profile rather than always pointing at the default profile. The public shortcut remains hidden when that selected profile has not been published.

This is a profile-context selector, not an account switcher. The existing account menu and multi-account session behaviour are unchanged.

## 4. Dashboard overview layout

The dashboard now contains:

### Active profile summary
- active username and Snoozer URL;
- current status: Draft / not published, Live / up to date, or Live / unpublished changes;
- stable numeric UID;
- public profile shortcut only when a live publication exists;
- direct Edit Profile and Customise Profile actions.

### Performance summary
- recorded profile views within the existing plan retention period;
- link clicks within the existing retention period;
- recorded views over the last seven UTC calendar days;
- previous-week comparison only when the plan retains at least 14 analytics days;
- alias usage and remaining alias allowance.

The labels explicitly say recorded events. No unique-person metric, new tracking identifier, visitor feed or additional analytics event has been introduced.

### Plan and account usage
Uses the existing validated `get_my_plan` result:
- current plan name;
- published profile usage against profile quota;
- media usage against media storage quota;
- link to Plan & Usage.

If the plan response is unavailable or invalid, the UI says usage is unavailable rather than inventing values.

### Profile checklist
Keeps the existing avatar, biography, Discord Presence, social-link and recorded-view checks, with direct links to the corresponding editor or settings areas.

### Quick actions and connections
Provides direct navigation to Page Builder, Appearance, Links, Media Library and Publish History. The connection panel distinguishes Discord Presence configuration from Google sign-in identity status. It does not claim that the Discord worker is online merely because settings are saved.

### Performance detail
Retains the existing seven-day device breakdown and profile-view chart, using the same analytics RPC results and UTC date handling.

## 5. Files changed

| File | Change |
|---|---|
| `src/lib/studio-profile-list.ts` | Shared strict profile-summary and list schemas |
| `src/components/studio-profile-switcher.tsx` | Client-side selection restricted to verified-owner summaries |
| `src/components/studio-topbar.tsx` | Adds profile switcher and selected-profile live shortcut |
| `src/components/studio-sidebar.tsx` | Selected-profile public page and QR shortcuts |
| `src/app/studio/layout.tsx` | Read-only session RPC loading and validation of profile summaries |
| `src/app/studio/page.tsx` | Rebuilt overview and creator performance/usage areas |
| `src/app/studio/plan/page.tsx` | Reuses the shared profile-list validator |
| `src/app/studio/studio-dashboard-phase2.css` | Responsive Phase 2 dashboard and profile-switcher styling |
| `tests/studio-profile-list.test.ts` | Strict schema tests |
| `tests/studio-visual-overhaul.test.ts` | Shell, list RPC, overview contract and route preservation checks |

## 6. Explicitly unchanged

- No new database function, table, view or migration.
- No production schema, RLS, grants, function body, Auth or Storage policy changes.
- No manual invocation of `list_my_profiles()` against real profile rows during the audit.
- No edits to `get_my_plan`, analytics, alias or Discord Presence RPCs.
- No change to the profile publication snapshot or revision model.
- No change to autosave, undo/redo or conflict recovery.
- No change to the live Stripe products, prices, checkout, webhook or billing portal.
- No change to Render service settings or deployment state.
- No merge into main and no pull request opened.

## 7. Testing and validation status

New automated coverage:
- `tests/studio-profile-list.test.ts` — accepts valid owner-profile summaries and empty lists; rejects invalid UUIDs, usernames, publication types and unexpected fields.
- `tests/studio-visual-overhaul.test.ts` — asserts the layout uses the existing owner-scoped RPC, validates its output, shares the schema with Plan & Usage, restricts selections to server-provided IDs, preserves dashboard data-source usage, and keeps all 24 Studio route files present.
- Existing `tests/database.test.ts` — already validates the database function's verified-owner and cross-account behaviour.

The current CI workflow does not run on feature-branch pushes. No PR has been opened, and no local checkout or execution environment is available through the GitHub repository connection. Therefore the new tests are authored but **not yet executed**.

Required validation before Phase 2 can be called test-passing:
- `npm run audit`
- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run test:e2e` using a disposable local Supabase test environment
- full five-shard PR CI
- manual multi-profile switching and dashboard review on desktop, tablet and mobile.

## 8. Phase 2 acceptance checklist

- [x] Inspect the existing `list_my_profiles()` function body, return shape and execute grants read-only.
- [x] Confirm the existing database test for owner isolation.
- [x] Add a strict shared Zod profile-list schema.
- [x] Use the shared schema in the Studio shell and Plan & Usage page.
- [x] Add a switcher restricted to profiles returned by the authenticated owner RPC.
- [x] Preserve route, other query parameters and hash when switching.
- [x] Update sidebar/topbar live-page shortcuts for the selected profile.
- [x] Rebuild the dashboard around active profile, metrics, checklist, usage and quick actions.
- [x] Retain existing analytics, plan, alias and integration sources.
- [x] Keep unpublished profiles from appearing as public links.
- [x] Add schema and dashboard regression tests.
- [ ] Execute lint, typecheck, unit, build and browser tests.
- [ ] Complete visual review at desktop, tablet and phone widths.

Phase 3 may begin on this same feature branch after Phase 2's code review. Do not merge, apply production Supabase changes or deploy as part of the next phase.
