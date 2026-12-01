# Snoozer Studio 2.0 — Phase 8 final integration and release acceptance

**Date:** 30 November 2026  
**Status:** Final cross-phase integration coverage and CI-discovered UI corrections committed; awaiting latest-head pull-request CI  
**Branch:** `feature/snoozer-studio-2.0-phase0`  
**Base:** `main` at `2ac4b7dddbe8ebcb1bc9bc1fee6332233b40b467`  
**Scope:** integrated browser acceptance for the selected-profile Studio journey, Link Manager filters, accessible Widget Manager tabs and Guestbook moderation filters

## 1. Outcome

Phase 8 is the cross-phase release gate for the Studio 2.0 redesign. It does not introduce a new editor, widget type, profile field or database contract. Instead, it connects the work from Phases 1–7 in one disposable-Supabase browser journey and adds a source-level integration suite for the shared shell, route context and renderer boundaries.

The release remains gated on the full pull-request CI pipeline. The branch must not be merged or deployed merely because the implementation and test files have been committed.

## 2. Integrated browser acceptance

The existing multi-profile browser journey now verifies these final interactions after switching to the second profile:

### Link Manager
- The live draft summary appears in the existing Links editor panel.
- Search by existing link label/provider/URL is available.
- The All / Visible / Hidden filter group is present.
- Selecting Hidden updates its `aria-pressed` state.
- Returning to All restores the complete list view.

The fixture profile has no configured links at this point, so this checks the empty-profile path without adding or publishing test links.

### Widget Manager
- All four existing widget tabs are present.
- Every tab points to a mounted tabpanel.
- Inactive panels are hidden and their fieldsets disabled.
- The tab strip moves to the first item with Home and moves right with ArrowRight.
- Returning to Guestbook leaves the original widget configuration unchanged.

This is run in the disposable local Supabase test project only.

### Guestbook moderation
After publishing the selected profile, the browser journey opens the owner queue using that profile's ID. It verifies:
- the moderation page and its public-visibility explanation;
- the sender/message search field;
- the Pending status filter;
- filter/search/profile state retained in the URL;
- the latest-loaded queue summary.

The test deliberately uses a search term that cannot match a real fixture message. It does not create visitor messages or approve, reject or delete user data.

## 3. Cross-phase source regression

A new Vitest file, `tests/studio-2.0-final-integration.test.ts`, checks:
- the five navigation workspaces and required Studio destinations;
- contextual utility routes and nested Guestbook navigation resolution;
- selected-profile query parameters, existing query parameters and URL fragments;
- the shared `StudioEditorPage` entry points for Builder, Appearance, Links and Widgets;
- continued use of one `Editor`, `useDraftEditor` and shared `ProfileCard` renderer;
- ordered loading of the Phase 2–7 Studio styling layers;
- presence of the cross-phase browser acceptance steps.

Existing Phase 6 and Phase 7 regression tests remain in the suite.

## 4. Production Supabase review and boundary

The connected production project was identified read-only as:
- project: `snoozer-production`;
- project ref: `edgptbiwswcdmmxzwhxv`;
- status: `ACTIVE_HEALTHY`;
- PostgreSQL: `17.12.0.000`;
- region: `eu-west-1`.

The Phase 8 branch diff contains **no** `supabase/` files, migration SQL, RPC changes, policy changes, grants, Auth changes or Storage changes. Phases 0–7 likewise preserve the existing profile, link, widget, publication and owner-moderation server contracts.\n\nThe final CI review also identified two presentation/accessibility defects in the shared Studio UI. The responsive Page Builder breakpoint now resets the preview grid row so the preview cannot overlap the inspector, and the Guestbook moderation status control now has an explicit accessible name. These changes do not alter any server contract or stored data.

### Existing migration-history drift remains a hard stop

A fresh read-only comparison reports:
- 200 SQL migration files in the repository;
- 200 applied entries in the hosted migration registry;
- 20 repository version IDs that are not present in hosted history;
- 20 hosted version IDs that are not present in repository filenames.

Matching counts do not mean that the histories align. This mismatch predates Studio 2.0 and is documented in the Phase 0 audit. Previous targeted filename corrections do not remove the remaining unrelated drift.

**No production migration is required by Phase 8. Do not run `supabase db push`, replay the migration directory, rename remaining migration versions, or apply unrelated DDL as part of this release.** The repository migration set is exercised only against the disposable Supabase instances used by CI. The production project was inspected read-only; no account rows, profile contents, customer records or media were queried or modified.

The Supabase CLI v3 release now defaults database commands to the local stack and requires explicit `--remote` plus confirmation for hosted mutations. CI uses a pinned `supabase@3.1.0` for its disposable stack; this Phase 8 change adds no hosted CLI command. See the [Supabase CLI v3 breaking-change notice](https://supabase.com/changelog/supabase-cli-v3) and [migration guide](https://supabase.com/docs/guides/local-development/cli/migrating-to-v3).

## 5. Render release path

The intended Render target was confirmed read-only:
- service: `snoozer-uk-production`;
- service ID: `srv-dbts6jon74is73en2rjg`;
- linked repository: `Truwty/snoozer-uk`;
- linked branch: `main`;
- auto-deploy: enabled, on commit;
- current service region: Frankfurt.

Once the pull request is merged, that main-branch commit is expected to trigger the service's automatic deployment. Do not trigger a second manual deploy after the merge. A deployment request/queue is not release evidence; confirm the target commit is `live`, then exercise the service and inspect recent error logs before recording the release as complete.

The Render service currently reports the URL `https://snoozer-uk-staging.onrender.com` even though its service name is production. That provider URL naming is preserved; the verified service ID and linked main branch are the release target.

## 6. Files changed in Phase 8

| File | Change |
|---|---|
| `e2e/supabase.spec.ts` | Extends the multi-profile local-Supabase journey with Link Manager filters, Widget Manager keyboard/tabpanel behaviour and Guestbook moderation filtering |\n| `src/app/studio/studio-builder-phase3.css` | Assigns explicit responsive grid rows/columns to the Page Builder sidebar, inspector and preview so the preview cannot overlap or block editor controls |\n| `src/app/studio/widgets/guestbook/page.tsx` | Gives the moderation status filter an explicit accessible label for assistive technology and browser automation |
| `tests/studio-2.0-final-integration.test.ts` | Adds cross-phase navigation, profile-context, shared-editor, renderer and CSS-order regression checks |
| `docs/studio-2.0-phase8-final-acceptance.md` | This final-phase release and validation record |
| `docs/README.md` | Adds the Phase 8 guide to the Studio 2.0 documentation index |

No database schema, migration, Auth/Storage policy, Render service setting or environment variable changed in Phase 8. The two scoped UI corrections above are the only production-source fixes added after the integrated acceptance run exposed them.

## 7. Explicitly unchanged

- No production Supabase migration, SQL, table, view, function, trigger, RLS policy, grant, Auth setting or Storage policy.
- No production account/profile/customer/media data read or written.
- No change to widget schema, link shape, publication snapshot, plan limits, entitlement logic, poll identity or owner moderation checks.
- No change to Stripe products, prices, checkout, webhooks or billing.
- No change to Render service settings, environment variables, workspace, health-check settings or secrets.
- No change to the public profile renderer or public templates.
- No merge, pull request merge or Render deployment has occurred at the time of this report.

## 8. Release validation plan

The branch has not been merged. The full CI workflow is triggered by the pull request and includes:
- full Git-history secret scan;
- dependency/policy audit;
- ESLint;
- TypeScript typecheck;
- Vitest and Node unit/database tests;
- Next.js production build;
- five Playwright shards against disposable Supabase instances;
- aggregate `validate` check.

The branch's local test execution is not claimed. CI must pass on the latest PR head before merge. Any failure must be fixed and re-run on the new head; older green runs do not validate later commits.

After CI passes:
1. Review the complete PR diff and current head SHA.
2. Merge the PR into `main` using the verified head SHA.
3. Allow Render's existing on-commit auto-deploy to start the main release.
4. Monitor the exact deploy until it is `live`.
5. Request the production website and key Studio routes, then inspect recent service error logs.
6. Re-check the deploy commit SHA and Supabase project remains healthy. No migration should be applied for this branch.

## 9. Phase 8 acceptance checklist

- [x] Keep the same Studio 2.0 feature branch and preserve all previous phases.
- [x] Exercise Link Manager search/filter controls in the existing multi-profile browser journey.
- [x] Exercise Widget Manager mounted tabpanels, disabled inactive fields and keyboard navigation.
- [x] Exercise Guestbook queue search, pending filter and selected-profile preservation.
- [x] Add cross-phase navigation, profile-context, shared-renderer and stylesheet-order tests.
- [x] Reconfirm the production Supabase project and migration history read-only.
- [x] Confirm there are no Studio 2.0 DDL changes to apply.
- [x] Confirm Render's main-branch automatic deployment target read-only.
- [ ] Pull-request CI passes on the latest head.
- [ ] Pull request reviewed and merged into main.
- [ ] Automatic Render deploy reaches `live` on the merge commit.
- [ ] Production smoke checks and recent-error-log review pass.
- [ ] Post-release Supabase health and deployment commit are verified.

Phase 8 is the final Studio 2.0 implementation phase. Merge/deploy completion is recorded separately from code completion and CI acceptance.
