# Snoozer Studio 2.0 — Phase 6 implementation

**Date:** 30 November 2026  
**Status:** Link Manager UX implemented on the Studio 2.0 feature branch  
**Branch:** `feature/snoozer-studio-2.0-phase0`  
**Scope:** link visibility summary, searchable link list, visibility filters, safe ordering affordances and responsive styling

## 1. Outcome

Phase 6 improves the Links tab inside the existing shared Studio editor. The route, draft model and save pipeline remain the same. Creators can now scan how many links are visible, hidden and still available under the current plan, then search the existing list by label, detected provider or URL and filter it by visibility.

The work is a presentation and local interaction improvement. It does not introduce a second link editor, a new Server Action or a client-side persistence path.

## 2. Link Manager behaviour

### Current draft summary

The editor derives three figures directly from its current draft:

- **Visible:** links whose existing `hidden` value is not `true`.
- **Hidden:** links whose existing `hidden` value is `true`; these remain in the draft but are not shown publicly.
- **Remaining slots:** the non-negative difference between the existing plan-derived link limit and the current number of saved draft links.

When an account is over the current link allowance, the existing warning remains visible and the summary explicitly reports that the profile is over its current plan limit. No entitlement or quota rule has changed.

### Search and visibility filters

The manager can search by:
- link label;
- full destination URL;
- provider name detected by the existing `socialProviderForUrl` catalogue.

The All, Visible and Hidden filters operate on the existing `content.links` array. Results retain their original array index, so the existing edit and visibility controls continue targeting the correct link.

An empty-result state offers a direct way to clear the search and filters. Creating a link through a provider, custom URL, quick-add control or audio-track action also clears the filters first so the newly added row remains visible and focusable. Search and filter state is local UI state only; it is not written into the profile.

### Ordering safety

The existing pointer/touch drag reorder and Move up / Move down actions remain the ordering mechanism. While search or a visibility filter is active, drag handles are hidden and the move buttons are disabled. The page explains that filters must be cleared before reordering the complete list.

This avoids an apparently complete reorder operation being performed against a partial, filtered list. With the default All view and an empty search, the existing drag and keyboard-operable move controls remain available.

## 3. Existing contracts preserved

Phase 6 keeps the existing:
- `useDraftEditor` autosave, explicit save/publish, undo/redo and revision-conflict recovery;
- profile-aware `StudioEditorPage` route and selected-profile context;
- plan-derived `linkLimit` and over-limit-after-downgrade behaviour;
- social provider catalogue, search categories and provider icons;
- safe HTTP/HTTPS validation for custom URLs;
- optional custom icon upload and existing private media references;
- icon/text display mode and detected provider icons;
- per-link visibility state and existing public-renderer behaviour;
- profile link ordering and `usePointerReorder` implementation;
- shared `ProfileCard` preview and separate publication flow.

No link IDs, profile schema fields, RPCs, Server Actions or database functions were added.

## 4. Responsive styling and accessibility

The Phase 6 stylesheet is scoped to the Studio main content. It styles the summary cards, search and filter controls, visible/hidden status markers, result-empty state and link rows.

The search is explicitly labelled. Visibility controls expose their selected state through `aria-pressed`, filter feedback uses a status region, keyboard focus has a visible outline, and the controls collapse to a single-column toolbar on narrower screens.

## 5. Files changed

| File | Change |
|---|---|
| `src/components/editor.tsx` | Adds derived link counts, local search and visibility filters, filtered result rendering and safe ordering guards |
| `src/app/studio/studio-links-phase6.css` | Adds scoped responsive Link Manager styling |
| `src/app/studio/layout.tsx` | Loads the Phase 6 stylesheet after the existing Phase 5 layer |
| `tests/studio-link-manager-phase6.test.ts` | Adds source-regression coverage for summaries, search, filters, ordering, preserved editor contracts and responsive styling |
| `docs/studio-2.0-phase6-implementation.md` | This implementation and acceptance record |
| `docs/README.md` | Adds the Phase 6 guide to the documentation index |

## 6. Explicitly unchanged

- No Supabase migration, SQL, table, view, function, trigger, RLS policy, grant, Auth setting or Storage policy changed.
- No production Supabase user/profile data was read or written for this phase.
- No new RPC, database schema, Server Action or entitlement rule was introduced.
- No change to URL safety validation, custom icon upload or private-media ownership.
- No change to profile autosave, revision conflict handling, undo/redo, publication snapshots or live publishing.
- No change to Stripe products, prices, checkout, webhooks or billing.
- No change to the public profile renderer or public template routes.
- No merge into `main`, pull request creation or Render deployment.

## 7. Validation status

A Vitest source-regression file was added to check:
- visible, hidden and remaining-slot summaries;
- search across labels, URLs and recognised provider names;
- visibility filter states and original array index preservation;
- the guard that disables reorder controls while filtered;
- continued use of the existing draft editor, move function, custom URL flow, social provider catalogue and quota;
- stylesheet ordering, responsive breakpoints and focus treatment.

The GitHub repository connection does not provide a local working tree or package execution environment. The new test and the wider suite have **not** been executed. Lint, typecheck, build and browser acceptance have also not been run. No CI run is claimed.

Required validation before acceptance:
- `npm run audit`
- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run test:e2e` against the disposable local Supabase environment
- Full five-shard pull-request CI
- Manual verification of All / Visible / Hidden search, clear filters, link edit, hide/show, custom URL, custom icon, move controls and drag reorder at desktop/tablet/mobile widths

## 8. Phase 6 acceptance checklist

- [x] Continue on the existing Studio 2.0 feature branch.
- [x] Show visible, hidden and remaining link capacity from the current draft and plan limit.
- [x] Search links by label, provider or URL.
- [x] Filter the list by All, Visible or Hidden.
- [x] Preserve original link indices when rendering filtered results.
- [x] Prevent reorder while filtered and explain how to restore full-list ordering.
- [x] Keep existing custom URL, provider, visibility, icon and draft-save flows.
- [x] Add scoped responsive and accessible styling.
- [x] Add source-regression tests.
- [ ] Execute unit/source tests, lint, typecheck and build.
- [ ] Execute browser tests and complete manual interaction acceptance.

Phase 7 may continue on this same feature branch after Phase 6 code review. Production Supabase changes, merging and deployment remain outside the phase unless separately and explicitly requested.
