# Snoozer Studio 2.0 — Phase 5 implementation

**Date:** 30 November 2026  
**Status:** Template Library and preview workflow implementation on the dedicated feature branch  
**Branch:** `feature/snoozer-studio-2.0-phase0`  
**Scope:** template discovery filters, profile-aware context, community tab correctness, preview-to-editor handoff and responsive styling

## 1. Outcome

Phase 5 improves the existing Studio Template Library and the full-page template preview. It does not create a new template catalogue, new user-submission model, new RPC or a new profile data format.

The library now makes the target profile explicit, exposes the existing theme filter, preserves the selected sort when moving between pages, and displays community results consistently with Favourites and Recent. The full preview carries the selected profile and provides a direct handoff into the existing editor workflow.

The public `/templates` gallery is not changed by this phase.

## 2. Template discovery

### Profile context

When a profile draft is available, the library shows which profile will receive a design. The notice explicitly explains that template application is a draft action and that the live profile changes only after a separate publish action.

The context is carried into:
- full template preview links;
- copied template preview links;
- the editor handoff from the preview page;
- the return link to the library;
- the existing profile-aware editor route.

Profile IDs continue to come from the authenticated draft lookup. No arbitrary query UUID is treated as an owned profile.

### Filters and pagination

The existing server-side filter parser remains authoritative. Phase 5 exposes its existing theme filter alongside search, category, colour treatment, composition and sort.

Pagination now retains the `newest` sort state as well as the selected profile and the other active filters. Clearing filters continues to return to the current library tab and preserve explicit profile context.

### Community favourites and recent history

Community templates are now filtered through the same saved activity IDs used by the corresponding tabs:
- Favourites displays community entries whose IDs are in the account's favourites.
- Recent displays community entries in the activity's recorded order.
- The library tab continues to show the approved community results returned by the existing listing RPC.

The community rating selector uses the viewer's existing saved rating where the metrics RPC provides it, rather than defaulting every community card to five stars.

No new tracking, ratings write path or activity RPC was added.

## 3. Full preview and editor handoff

The full preview resolves the same selected draft profile as the library. When a draft exists, the action uses the established `useStudioTemplate` Server Action with that profile ID.

The action retains the existing semantics:
- built-in templates open the existing Studio editor with the template preselected for review;
- community templates follow the existing community-template application path;
- the editor's existing **Apply template design** control applies the built-in design to the current draft;
- publication remains a separate, explicit action.

The preview copy makes this distinction clear. It does not say that a built-in template has been applied merely because the creator opened the editor.

The profile preview is still the shared `ProfileCard` renderer. No separate renderer, client-side profile copy or new publication action was introduced.

## 4. Responsive Template Library styling

The new Phase 5 stylesheet:
- gives the Template Library a consistent discovery header, summary counts and tab strip;
- presents filter controls in a three-column grid on wide screens and stacks them as the viewport narrows;
- uses a responsive card grid with larger, consistently contained profile previews;
- keeps template actions, rating controls, creator metadata and category tags readable;
- styles the full preview as a dedicated canvas;
- keeps selected-profile context visible at narrow widths;
- respects reduced-motion preferences.

All selectors are scoped to Studio template routes. Public template page styling is unchanged.

## 5. Files changed

| File | Change |
|---|---|
| `src/app/studio/templates/page.tsx` | Adds explicit theme filtering, profile context, sort-preserving pagination and community Favourites/Recent filtering |
| `src/app/studio/templates/preview/page.tsx` | Resolves the selected draft and adds the existing editor handoff with selected-profile context |
| `src/app/studio/studio-templates-phase5.css` | Adds responsive Template Library, card, filter and full-preview styling |
| `src/app/studio/layout.tsx` | Loads the Phase 5 template stylesheet after the Phase 4 styling |
| `tests/studio-visual-overhaul.test.ts` | Adds source-level coverage for discovery filters, tab semantics, profile handoff, editor action and responsive styling |
| `e2e/supabase.spec.ts` | Extends the disposable-local-Supabase profile journey to cover profile-aware filters, sort-preserving pagination and template preview/editor application |
| `docs/studio-2.0-phase5-implementation.md` | This implementation and acceptance record |
| `docs/README.md` | Adds the Phase 5 guide to the documentation index |

## 6. Explicitly unchanged

- No Supabase migration, table, view, function, trigger, RLS policy, grant, Auth setting or Storage policy changed.
- No production Supabase data or profile rows were read or written for this implementation.
- No new RPC, database schema, server action or entitlement rule was introduced.
- Existing community-template moderation, approval, rating, favourites, recent-use, reporting and submission actions remain in place.
- Existing template ownership, privacy exclusions and plan restrictions remain unchanged.
- Existing `useStudioTemplate` and editor template-application semantics remain authoritative.
- No change to profile autosave, revision conflict handling, undo/redo, publication snapshots or live publishing.
- No change to Stripe products, prices, checkout, webhooks or billing.
- No change to the public `/templates` route.
- No merge into `main`, pull request creation or Render deployment.

## 7. Validation status

Source-level assertions were added for:
- the available filter fields, including theme;
- sort preservation during pagination;
- community Favourites and Recent filtering;
- profile context on the library and preview;
- the existing Server Action and draft-specific profile ID on the handoff;
- the existing editor apply action and separate publish step;
- responsive card/filter/preview styling and reduced-motion treatment.

A disposable-local-Supabase Playwright journey was extended to verify:
- selected profile context in the library;
- theme and sort filters;
- pagination retaining the sort and selected profile;
- preview route continuity;
- navigation into the existing editor;
- applying the selected template before publishing.

The GitHub repository connection does not provide a local working tree or package execution environment. Automated tests, lint, typecheck, build and browser tests have **not** been executed. The E2E scenario is written for the existing disposable local Supabase stack and must not be pointed at production.

Required validation before acceptance:

- `npm run audit`
- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run test:e2e` with the disposable local Supabase environment
- Full five-shard pull-request CI
- Manual review of Library, Favourites, Recent, Uploads, Create and full preview on desktop/tablet/mobile
- Manual verification that the preview handoff preserves the selected profile and that the editor still separates Apply template design from Publish page

## 8. Phase 5 acceptance checklist

- [x] Continue on the existing Studio 2.0 feature branch.
- [x] Show the active draft profile in the Template Library.
- [x] Expose the existing theme filter.
- [x] Preserve the current sort value through pagination.
- [x] Filter community results correctly for Favourites and Recent.
- [x] Retain an existing community rating when editing a card's rating value.
- [x] Preserve profile context in preview, copied preview links and return navigation.
- [x] Connect the full preview to the existing template Server Action.
- [x] Preserve the distinction between editor application and publication.
- [x] Add scoped responsive styling and reduced-motion treatment.
- [x] Add source-level regression assertions.
- [x] Extend the disposable-local-Supabase E2E journey.
- [ ] Execute unit/source tests, lint, typecheck and build.
- [ ] Execute the extended E2E journey and five-shard CI.
- [ ] Complete manual visual/interaction acceptance.

Phase 6 may continue on this same feature branch after Phase 5 code review. Production Supabase changes, merging and deployment remain outside the phase unless separately and explicitly requested.
