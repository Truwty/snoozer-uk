# Snoozer Studio 2.0 — Phase 0 implementation audit

**Audit date:** 30 November 2026  
**Status:** Phase 0 baseline documented; no Studio application code changed  
**Working branch:** feature/snoozer-studio-2.0-phase0  
**Base branch:** main  
**Base commit:** 2ac4b7dddbe8ebcb1bc9bc1fee6332233b40b467  
**Baseline source:** merged PR #176, “Visual overhaul: complete phases 1–9”

## 1. Purpose and decision

Phase 0 establishes what exists today before Studio 2.0 changes the information architecture or editing experience. This document is the baseline against which later phases must be designed, implemented and tested.

The audit confirms that main already contains a Snoozer V2 design system and a first Studio visual refresh. Studio 2.0 must extend that foundation. It must not discard the existing visual overhaul and replace it with a second, competing design system.

The redesign is a presentation, navigation and workflow project first. Existing routes, data models, Server Actions, RPC contracts, database ownership rules, publication semantics, media handling, entitlement checks and billing behaviour are considered protected interfaces.

**Phase 0 did not change application source, tests, database schema, migration history, RLS policies, Auth configuration, Stripe settings or Render configuration.** Supabase inspection was read-only. No deployment or merge was performed.

## 2. Repository baseline

| Item | Verified state |
|---|---|
| Repository | Truwty/snoozer-uk |
| Default branch | main |
| Baseline commit | 2ac4b7dddbe8ebcb1bc9bc1fee6332233b40b467 |
| Baseline commit time | 30 November 2026, 12:53:17 UTC |
| Baseline merge | PR #176 |
| PR #176 | Merged; 40 commits, 73 files changed |
| Working branch | feature/snoozer-studio-2.0-phase0 |
| Working branch starting SHA | 2ac4b7dddbe8ebcb1bc9bc1fee6332233b40b467 |
| Runtime | Next.js 16.4.6, React 19.3.1, TypeScript 6.0.3 |
| Supabase packages | @supabase/ssr 0.12.7; @supabase/supabase-js 2.119.0 |
| Node engine | 24.x or 26.x |
| Styling foundation | src/app/tokens.css and src/app/design-system.css |
| Studio styling layer | src/app/studio/studio-refresh.css plus route-family styles |

The latest main merge is the correct source of truth for this work. Earlier Studio redesign and visual-overhaul branches are historical references only; do not base this work on an older branch or copy older files over main.

### CI baseline

PR #176's source-head run #46414992225 completed its full validation: Security and quality checks and all five Playwright browser shards passed, as did prepare/validate. The current main merge-triggered run #46422941165 reports overall success, but the security/quality and browser jobs were skipped by the workflow's merged-PR fast path. Do not describe that second run as a fresh full browser run.

Relevant evidence:
- PR #176: https://github.com/Truwty/snoozer-uk/pull/176
- Full source-head CI: https://github.com/Truwty/snoozer-uk/actions/runs/46414992225
- Main merge CI: https://github.com/Truwty/snoozer-uk/actions/runs/46422941165

No new tests were run during this audit. Phase 0 changed documentation only; its documentation commits still require their own branch checks if the repository workflow triggers them.

### Repository governance observation

GitHub's branch API reported main as unprotected, with protection disabled and no required status checks shown. This is a repository governance finding, not a reason to change branch settings during this product redesign. It should be handled separately by the repository owner.

Two unrelated pull requests were open at the time of the audit: #102 (security/public-release hardening) and #92 (Discord API/legal clarification). Neither targets the Studio 2.0 branch. Do not retarget, close or merge them as part of this work.

## 3. Current Studio route inventory

There are 24 page files beneath src/app/studio. They do not represent 24 independent product areas: several are editor entry points, previews, redirects or staff-only screens.

| Route | Current responsibility | Phase 0 classification |
|---|---|---|
| /studio | Account overview, active-profile summary, statistics, completion checklist and quick actions | Main dashboard |
| /studio/account | Account identity, sign-in methods, MFA, recovery, sessions, preferences and gifts | Account-wide |
| /studio/analytics | Profile view/click reporting, traffic, device, links, country opt-in and export | Profile analytics |
| /studio/badges | Retired compatibility route; redirects to Studio overview | Legacy badge system retired during replacement |
| /studio/billing-diagnostics | Staff-only billing diagnostics | Restricted; not a public navigation item |
| /studio/builder | Main page editor entry point | Core builder |
| /studio/customize | Opens the shared editor on Design | Design entry point |
| /studio/links | Opens the shared editor on Links | Link entry point |
| /studio/widgets | Opens the shared editor on Widgets | Widget entry point |
| /studio/settings | Opens the shared editor on Settings: profile SEO, username, aliases, domains and lifecycle | Profile settings entry point |
| /studio/discord | Optional Discord Presence configuration and service readiness | Integration |
| /studio/discovery | Public directory and related-creator preferences | Growth/discovery |
| /studio/growth | Referral link and aggregate referral reporting | Growth |
| /studio/history | Recent publication snapshots and schedule state | Publishing |
| /studio/history/[revision] | Owner-scoped publication preview and restore-to-draft action | Publishing |
| /studio/image-host | Media library, folders, text pastes and add-on status | Assets |
| /studio/plan | Plan, usage, quotas and billing portal/checkout presentation | Account billing |
| /studio/plan/gifts | Environment-gated gift workflow | Conditional billing |
| /studio/spotify | Instructions for official Spotify embeds | Integration guidance |
| /studio/templates | Built-in/community template catalogue, filters, favourites and ratings | Design library |
| /studio/templates/preview | Preview of an individual template | Design library |
| /studio/gallery | Redirects to /studio/customize | Compatibility route |
| /studio/gallery/folders | Redirects to /studio/customize | Compatibility route |
| /studio/widgets/guestbook | Guestbook moderation queue | Widget moderation |

Important distinctions:
- /studio/settings is profile settings inside the shared profile editor. It is not the same as /studio/account.
- /studio/account owns account-wide security and identity settings.
- /studio/billing-diagnostics is staff-gated; it must not be promoted into ordinary creator navigation.
- /studio/gallery and /studio/gallery/folders are compatibility redirects, not separate active galleries.
- /studio/plan/gifts is conditional and must retain its existing environment and payment gates.

## 4. Current navigation and shared shell

The existing navigation source is src/lib/studio-navigation.ts. It defines two groups and nine destinations:

**Account:** Overview, Analytics, Settings.  
**Main:** Customize, Links, Premium, Image Host, Templates.

The current StudioSidebar additionally provides:
- collapsible desktop navigation;
- mobile navigation open/close behaviour and Escape handling;
- active-route selection;
- preservation of the selected profile query parameter for Studio links;
- Ctrl+K command-palette access;
- Help Centre link;
- public-profile shortcut and QR share when applicable;
- account footer/control.

The current shell is assembled in src/app/studio/layout.tsx. It resolves the current draft, publication state and account locale, then wraps Studio routes with StudioSidebar and the shared Studio style layers.

The existing navigation is intentionally small and incomplete relative to the total feature set. Phase 1 may reorganise it, but new navigation must not orphan routes, remove useful shortcuts, expose staff-only routes, lose profile context or make conditional features appear universally enabled.

Existing tests assert the exact old two-group navigation. Updating navigation will therefore require deliberate, reviewed updates to tests/studio-navigation.test.ts and the related Studio visual regression assertions. Do not delete these tests simply to make a new navigation pass.

## 5. Current editor architecture

The main editor is not a collection of independent forms. It is a shared editor experience reached through builder, customize, links, widgets and profile-settings routes.

Key files:
- src/components/studio-editor-page.tsx — resolves profile, plan and entry mode; loads aliases, publication schedule, domains and Image Host status.
- src/components/editor.tsx — editor workspace, tabs, content controls, media controls, template application, publishing controls and preview.
- src/components/use-draft-editor.ts — draft state, undo/redo, autosave, revision conflict detection and save/publish orchestration.
- src/components/profile-card.tsx — shared public-profile renderer and Studio preview renderer.
- src/components/studio-sidebar.tsx — navigation shell.
- src/lib/studio-navigation.ts — navigation definitions and search filtering.
- src/lib/profile.ts, profile-layout.ts, profile-blocks.ts and profile-widgets.ts — validated profile contracts.
- src/lib/entitlements.ts — typed plan/quota/capability contract.

### Existing editor tabs

The editor currently defines seven tabs:
1. Profile
2. Design
3. Links
4. Sections
5. Blocks
6. Widgets
7. Settings

The editing workspace also has:
- a left editor navigation and block library;
- a central form/editor column;
- a right preview aside;
- wide, 375px and 320px preview modes;
- selection from the preview into the matching editing tab;
- block drag-to-add and click-to-add;
- layout reordering with keyboard alternatives;
- shared rendering with the public ProfileCard.

The editor is approximately 59 KB of source in one React component. That is a maintainability and change-risk observation, not proof that it should be rewritten wholesale. Phase 0 recommends first separating stable data/controller contracts from presentation. Any component extraction must be incremental and keep the current behaviour covered.

## 6. Protected draft, save and publication contracts

The following are hard invariants.

### Private draft and optimistic concurrency
- Draft content remains private until published.
- A save is tied to the expected profile revision.
- The save transaction checks the expected revision and ownership.
- A stale revision must not silently overwrite a newer draft.
- A conflict must preserve local unsaved edits and offer an explicit reload/recovery path.

### Autosave and local editor history
src/components/use-draft-editor.ts implements:
- a one-second debounced autosave for valid edits;
- explicit save and publish intents;
- undo and redo over the current edit history;
- a busy/pending guard to avoid overlapping writes;
- preservation of failed edits;
- conflict detection;
- discard-and-reload recovery;
- a beforeunload warning while unsaved edits exist.

Do not replace this with a simplistic form submit or new client-only copy of the profile record. The visible save state must reflect confirmed server responses, not optimistic assumptions.

### Immutable publication snapshots
- Publish creates an immutable revision snapshot.
- The current live revision changes atomically.
- Draft edits after a publication must not alter the public snapshot.
- Restoring an old publication restores it into the private draft; it does not immediately republish.
- The history list retains the documented recent-version policy and protects live and pending scheduled snapshots.

### Scheduled publication
- One current schedule exists per profile.
- Scheduling captures a frozen snapshot.
- Activation rechecks ownership, entitlements and publication validity.
- Schedule times are explicit UTC.
- Plus or higher access is required under current entitlement rules.
- The Supabase scheduler is the server-side execution mechanism; the browser must not become the scheduler.
- If automatic scheduling is not configured or available, the UI must say so and must not imply guaranteed execution.

### Existing write surface
Production currently exposes five overloads of public.save_profile. The latest overload accepts profile, revision, identity, links, sections, appearance, SEO, widgets, page layout and blocks. Older overloads remain for compatibility. The editor uses the established server save path and revision-checked RPC.

Do not change function signatures, grants, database validation or publication behaviour merely to support a new editor layout. Any required schema or RPC change must be identified separately, tested on disposable Supabase first, reviewed against migration drift and authorised before production use.

## 7. Product capabilities to preserve

The detailed feature-by-feature inventory and regression matrix are in [studio-2.0-preservation-matrix.md](studio-2.0-preservation-matrix.md). The high-level protected areas are:

- profile claim and identity;
- display name, biography, avatar and profile URL;
- social-provider links, custom URLs, icon selection, visibility and ordering;
- text sections, typed blocks, widgets and unified page layout;
- themes, templates, appearance settings, effects and saved themes;
- background image/video, audio, cover art, cursor and custom icons;
- Image Host, folders and text pastes;
- publication, history, restore-to-draft, unpublish and schedule;
- analytics, CSV export and country opt-in;
- Discover and referrals;
- Discord Presence, YouTube, Twitch and Spotify official embeds;
- aliases, custom domains and SEO;
- subscription, usage, entitlements and billing;
- account identity, MFA, recovery, sessions, language, marketing, gifts and privacy workflows.

### Explicitly retired or restricted
The redesign must not reintroduce:
- creator marketplace, seller onboarding or Stripe Connect;
- creator storefronts, creator product purchases or paid creator memberships;
- Spotify OAuth, Spotify API tokens or Spotify Now Playing;
- arbitrary user HTML, CSS or JavaScript;
- persistent visitor identity tracking or unique-person analytics claims.

Phase 7 source verification reconciled this earlier observation: the public renderer hides the Guestbook before the click-to-enter gate is opened, and renders an enabled Guestbook only when the profile layout contains its Widgets item. The UI must preserve both conditions and must not imply that the widget appears on every profile by default.

Discord Presence must distinguish account connection, saved display settings and worker/service readiness. A saved setting does not prove that the presence worker is online.

## 8. Visual foundation already present on main

PR #176 completed the Snoozer V2 design-system and visual-overhaul phases. The canonical tokens are in src/app/tokens.css and shared primitives in src/app/design-system.css. Studio-specific layout and component styling are in src/app/studio/studio-refresh.css plus existing Studio route-family styles.

The published design-system guide establishes:
- dark obsidian surfaces;
- Snoozer lime as primary action colour and lagoon as a supporting accent;
- quiet borders with stronger focus/selected states;
- a controlled radius scale;
- system fonts without remote font dependencies;
- four-pixel spacing scale;
- 44px standard controls and 36px compact controls;
- restrained motion with prefers-reduced-motion support;
- shrink-safe responsive grid/flex behaviour;
- legacy token aliases retained during migration;
- public profile palettes (Midnight, Lagoon and Daybreak) remain separate from the global application palette.

Phase 1 must use these tokens and primitives. Do not introduce a second palette, a remote font dependency, inconsistent corner system, unrestricted glass effects or global CSS overrides that damage public profile themes.

Relevant references:
- docs/design-system.md
- src/app/tokens.css
- src/app/design-system.css
- src/app/studio/studio-refresh.css
- tests/design-system-foundation.test.ts
- tests/studio-visual-overhaul.test.ts

## 9. Current testing coverage

A source-tree inventory found 102 test/spec files: 83 unit/source tests and 19 Playwright E2E specs.

Existing Studio-specific coverage includes:
- tests/studio-navigation.test.ts — exact navigation contract and feature search;
- tests/studio-visual-overhaul.test.ts — 24 Studio route files, refresh styles, navigation controls and billing/editor/analytics connections;
- tests/visual-overhaul-regression.test.ts — keyboard navigation and responsive regression contracts;
- tests/design-system-foundation.test.ts — token, primitive and compatibility contracts;
- tests/studio-link-actions.test.ts — link actions;
- tests/profile-layout.test.ts, profile-blocks.test.ts, profile-widgets.test.ts, profile-designer.test.ts, profile-effects.test.ts and profile-audio.test.ts — profile contracts;
- tests/database.test.ts — migration replay and database invariants using disposable embedded PostgreSQL/PGlite;
- e2e/smoke.spec.ts — unauthenticated Studio redirect and broader application flows;
- e2e/supabase.spec.ts — deeper profile/auth/editor flows, skipped unless SNOOZER_TEST_LOCAL_SUPABASE=1 and a disposable local Supabase stack is configured;
- e2e/accessibility.spec.ts and visual-overhaul Playwright specs — accessibility, keyboard and responsive coverage.

The current Playwright configuration tests Chromium. The E2E suite uses five CI shards. The Supabase browser suite must use a disposable loopback/local environment only; never point it at production during tests.

### Required Phase 8/9 release checks
At minimum, the finished redesign must pass:
- npm run audit
- npm run lint
- npm run typecheck
- npm test
- npm run build
- npm run test:e2e against configured disposable test dependencies
- the existing five-shard CI pipeline
- manual authenticated visual review at desktop, tablet and phone widths
- manual editor flows for saving, conflict recovery, publication, restore, scheduling and media use.

A green source-level test alone is insufficient evidence that a real profile, connected identity, billing state or hosted integration works.

## 10. Supabase read-only baseline

The only connected Supabase project returned by the read-only project listing was named **snoozer-production**, status ACTIVE_HEALTHY, PostgreSQL 17.12.0, region eu-west-1.

Read-only inspection found:
- 200 applied migration-history entries;
- 161 tables in the private snoozer schema in the verbose table listing;
- RLS enabled on all 161 returned snoozer-schema tables;
- a representative set of profile read/write RPCs using SECURITY DEFINER with search_path set to the empty string;
- selected owner-scoped RPCs in the representative query did not grant EXECUTE to anon and did grant EXECUTE to authenticated.

This was schema and function metadata inspection only. It did not query account rows, profile contents, customer records or media. It is not a complete security audit of every function, view, policy or Storage object.

### Advisor snapshot

Read-only advisor results at the audit timestamp:

| Advisor | Severity | Count | Phase 0 treatment |
|---|---:|---:|---|
| RLS enabled with no policies | INFO | 163 | Review access model before any change; private-schema RPC design may be intentional |
| SECURITY DEFINER callable by anon | WARN | 17 | Separate security review; do not bulk-revoke |
| SECURITY DEFINER callable by authenticated | WARN | 192 | Review each function's intended role/authorization independently |
| Leaked-password protection disabled | WARN | 1 | Existing account-security follow-up; not a Studio UI change |
| Unused indexes | INFO | 113 | Performance review outside this redesign |
| Health advisor lints | — | 0 | No health advisor findings returned |

The no-policy finding is not evidence that every listed table should receive an auth.uid() policy. The private snoozer schema is used behind narrow RPC interfaces, and broad policy additions could expose private records. No advisor finding was changed during this audit.

Official remediation references:
- RLS/no-policy: https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy
- Anonymous SECURITY DEFINER grants: https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable
- Authenticated SECURITY DEFINER grants: https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
- Leaked password protection: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection
- Unused indexes: https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index

## 11. Critical pre-existing migration-history drift

The repository contains 200 SQL migration files and the connected production project reports 200 applied migration entries. Equal counts do not mean the histories align.

A comparison of repository migration filenames to production migration-history versions found:
- 20 repository version IDs not present in production history;
- 20 production version IDs not present in repository filenames;
- 23 distinct migration-name groups affected by different IDs or one-sided presence;
- two repository files named 20261130074852_automatic_profile_analytics_leaderboard.sql and 20261130074904_automatic_profile_analytics_leaderboard.sql have the same Git blob SHA and identical 5,078-byte contents; production history lists 20261130074852 only.

The full per-name comparison is in the preservation matrix appendix. This drift predates Studio 2.0 and was explicitly acknowledged in PR #176. A wholesale migration-directory replay against production is prohibited.

**Hard stop:** no Studio 2.0 phase may run supabase db push, apply migrations, alter production schema, reconcile migration history, rename migration versions or replay local SQL against production. A genuinely necessary schema change must be documented as a separate proposal, verified on disposable local Supabase, reviewed against the deployed schema and applied only after separate explicit production approval.

## 12. Documentation/source discrepancies to resolve deliberately

The current documentation is not a single fully refreshed snapshot:
- docs/PROGRESS.md is reviewed against an older commit and reports a 29 November status, 172 migrations and a staging project name. The live connected project listing now returns snoozer-production and 200 applied entries.
- docs/CONTINUE.md still describes Yapper PR #157 as active work; PR #157 is closed and merged.
- docs/visual-overhaul-phase-9.md records an earlier migration-drift comparison; current read-only comparison has changed to 20 unmatched version IDs in each direction and 23 affected migration-name groups.
- docs/profile-designer.md contains a feature-branch / hosted-acceptance caveat. Main now contains the designer source and production migration history contains profile_designer, but that alone does not prove every hosted option has passed acceptance.

These docs were not rewritten as part of Phase 0 because broad operational documentation reconciliation is outside this task. The implementation must distinguish:
1. present in source;
2. covered by automated tests;
3. confirmed against the connected hosted provider;
4. explicitly accepted by the operator.

### One product-state decision before Phase 4

The feature ledger and focused guides should be used to verify which advanced designer options are currently available on main and actually accepted in the hosted environment. Do not surface dormant, gated or feature-branch-only controls as live controls simply because a type/schema or component exists.

## 13. Phase 0 risks and implementation constraints

| Risk | Required control |
|---|---|
| Replacing the shared ProfileCard with a separate preview | Keep one renderer for Studio preview and published profile |
| Rebuilding save state in the UI | Keep useDraftEditor and revision-checked server save path |
| Multi-profile navigation losing context | Preserve profile query state through sidebar, search, tabs and route transitions |
| Profile/account setting confusion | Keep profile settings and account-wide security separate |
| Broad route consolidation breaking old links | Keep route aliases/redirects until replacement paths are proven |
| Plan features presented as UI-only | Keep entitlement validation server-side and database-backed |
| RLS or RPC shortcuts | Preserve owner checks, grants, locked search paths and narrow interfaces |
| Billing regression | Do not modify LIVE Stripe prices, checkout, webhooks or payment gates |
| Migration-history drift | No production migration or migration replay during the redesign |
| Analytics overclaim | Keep event-count methodology and privacy restrictions visible |
| Disabled or unavailable providers shown as working | Reflect real feature flags and worker readiness |
| Guestbook visibility overstated | Preserve the existing click-to-enter gate and require the profile Widgets layout item before describing public availability |
| Stale docs mistaken for current source | Verify source, schema and hosted acceptance separately |

## 14. Phase 0 completion checklist

- [x] Create dedicated branch from the latest main commit.
- [x] Confirm baseline commit and current main merge.
- [x] Inventory all 24 Studio route page files and classify redirects/restricted pages.
- [x] Inventory navigation and shared shell behaviour.
- [x] Inspect core editor, draft hook and shared ProfileCard.
- [x] Inventory current design-system tokens and Studio visual refresh.
- [x] Identify key profile, publication, entitlement and security invariants.
- [x] Inventory test coverage and CI evidence.
- [x] Read-only Supabase project, migration, table, function and advisor inspection.
- [x] Record pre-existing migration-history drift and duplicate migration file.
- [x] Record documentation/source discrepancies.
- [x] Create a feature-by-feature preservation matrix.
- [x] Make no production database changes, no merge and no deployment.

## 15. Phase 1 entry criteria

Phase 1 may begin on this same feature branch after Phase 0 documentation is reviewed.

Its first implementation tasks should be:
1. Add a new navigation definition without deleting current route destinations.
2. Map every existing route into the proposed Dashboard / Build / Grow / Manage / Account groups, including hidden/conditional and staff-only routes.
3. Preserve the selected-profile context across every new route, the global command palette and all editor links.
4. Reuse the current V2 design tokens and shared primitives.
5. Build the new shell behind the current routes before migrating individual page families.
6. Add tests for new navigation while retaining tests for legacy route compatibility.
7. Keep the existing editor entry points working until the unified workspace is fully migrated.

Phase 1 is not permission to change production Supabase, Stripe, Render or the main branch. The feature branch remains the only implementation target until a separate release decision is made.
