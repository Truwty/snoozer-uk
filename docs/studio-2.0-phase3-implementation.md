# Snoozer Studio 2.0 — Phase 3 implementation

**Date:** 30 November 2026  
**Status:** Page Builder workspace implementation on the dedicated feature branch  
**Branch:** `feature/snoozer-studio-2.0-phase0`  
**Scope:** three-panel editing workspace, page layers, selected-element preview, reordering and responsive builder layout

## 1. Outcome

Phase 3 improves the existing Page Builder workflow without replacing its editor state, profile renderer, save/publish handlers or data contracts.

The workspace now presents three clear working areas:

1. **Page structure and block library** — choose the editor area, add existing content types, inspect the page layer list, select a layer, reorder it, or show/hide supported content.
2. **Inspector** — edit the fields associated with the selected page area, section or block using the existing Profile, Design, Links, Sections, Blocks, Widgets and Settings panels.
3. **Live preview** — view the current draft using the shared `ProfileCard` renderer, change the preview viewport, select content on the canvas and reorder visible content with the existing drag controls.

The three-column workspace is used on wide screens, changes to a two-column layout at intermediate widths, and stacks vertically on narrow screens. Panel-only entry routes such as Customize, Links and Widgets keep their existing single-panel behaviour.

## 2. Page layers

The new Layers panel is derived from the already-normalised `pageLayout` model. It does not create a parallel content model or write separate layout data.

- Visible sections, blocks, links and enabled widgets are listed in page order.
- Hidden sections remain listed and can be shown again.
- Hidden native blocks are listed separately and can be restored.
- Selecting a layer opens its existing editor tab.
- Up/down controls call the established `moveProfilePageElement` function and update the same draft field used by canvas reordering.
- Visibility controls only change the existing `hidden` flag for sections and native blocks. Links retain their per-link visibility controls; widget configuration retains its existing enabled toggles.

The layer list is keyboard-operable with real buttons, pressed state and descriptive action labels. Empty pages have an explicit empty state.

## 3. Canvas selection

The existing ProfileCard preview reports the selected layout item to the editor. The editor stores only a local selection key; it is not persisted to the profile.

The shared renderer adds a selection outline only when it is rendered in preview mode and a selected key is supplied. Public profile rendering does not receive the selected key and therefore does not display editor selection styling.

The preview continues to use the same normalized page layout and draft content as before. Existing block drag-and-drop, on-canvas reorder controls, preview widths and template preview are preserved.

## 4. Draft and publishing safety

Phase 3 retains the existing `useDraftEditor` lifecycle, revision conflict handling, autosave, manual draft save, publication action, undo/redo and discard/reload recovery.

No new publishing action was introduced. Selecting, reordering or hiding a layer changes the same local draft content used by the existing editor. The existing server actions remain responsible for saving and publication validation.

The inspector's draft indicator is presentational and derives from existing `pending` and `edits` state.

## 5. Files changed

| File | Change |
|---|---|
| `src/components/editor.tsx` | Adds local layer selection, page-layer list, move/visibility actions and inspector heading |
| `src/components/profile-card.tsx` | Adds an optional preview-only selected-layer outline |
| `src/app/studio/studio-builder-phase3.css` | Adds three-panel workspace styling, layer controls, selected canvas state and responsive breakpoints |
| `src/app/studio/layout.tsx` | Loads the Phase 3 builder styles after the existing Studio 2.0 styles |
| `tests/studio-visual-overhaul.test.ts` | Corrects the Phase 2 profile-prop shell assertion and adds Phase 3 builder contract coverage |
| `docs/studio-2.0-phase3-implementation.md` | This implementation and acceptance record |
| `docs/README.md` | Adds the Phase 3 guide to the documentation index |

## 6. Explicitly unchanged

- No Supabase migration, table, function, trigger, RLS policy, grant, Auth setting or Storage policy.
- No production Supabase writes or calls to mutate profile data.
- No new RPC or change to the existing profile, layout or publication schema.
- No changes to Stripe products, prices, checkout, webhooks or billing.
- No changes to the existing block, section, widget, link, media, gallery, upload or entitlement server actions.
- No change to autosave conflict recovery, revision semantics, scheduled publishing, snapshot creation or unpublishing.
- No merge into `main`, pull request creation or Render deployment.

## 7. Validation status

Regression assertions were added for the layer model, selection wiring, shared preview, existing save/undo/redo/conflict actions, three-panel layout, panel-only route preservation and responsive styling.

The GitHub repository connection used for these edits does not provide a local working tree or a package execution environment. The tests, lint, typecheck, build and browser suite have **not** been executed. Static source checks and a branch comparison are still required before this phase can be called test-passing.

Required validation before acceptance:

- `npm run audit`
- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run test:e2e` with the disposable local Supabase test environment
- Full five-shard pull-request CI
- Manual review at desktop, tablet and phone widths
- Manual verification of select, reorder, hide/show, undo/redo, autosave conflict recovery, Save draft and Publish page

## 8. Phase 3 acceptance checklist

- [x] Build on the same Studio feature branch.
- [x] Add a dedicated layers panel based on the existing page-layout model.
- [x] Select a layer and open its existing editor panel.
- [x] Reorder visible layout items using the established layout helper.
- [x] Hide/show sections and native blocks using existing draft fields.
- [x] Add preview-only selected-element styling to the shared profile renderer.
- [x] Preserve existing save, publish, undo/redo and conflict recovery handlers.
- [x] Preserve panel-only entry routes.
- [x] Add responsive three-panel/two-panel/stacked layouts and reduced-motion support.
- [x] Add source-level regression assertions.
- [ ] Execute the automated test, lint, typecheck and build commands.
- [ ] Complete five-shard CI and manual visual/interaction review.

Phase 4 may continue on this same feature branch after Phase 3 code review. Keep production Supabase changes, merging and deployment outside the phase unless separately and explicitly requested.
