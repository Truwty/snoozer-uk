# Snoozer Studio 2.0 — Phase 4 implementation

**Date:** 30 November 2026  
**Status:** Appearance and Advanced Profile Designer workspace implementation on the dedicated feature branch  
**Branch:** `feature/snoozer-studio-2.0-phase0`  
**Scope:** organise the existing Advanced Profile Designer into accessible panels, improve responsive presentation and correct stale implementation documentation

## 1. Outcome

Phase 4 improves the Appearance → Design experience without introducing new appearance fields, new entitlements, new saved-theme RPCs or new profile write behaviour.

The existing Advanced Profile Designer is now organised into five navigable panels:

1. **Avatar frame** — style, ring colours, width, glow and frame motion.
2. **Background** — positioning, zoom, fit, colour tuning, overlays and blur.
3. **Link styling** — destination-specific appearance, shape, colours, border and hover.
4. **Entrance motion** — per-element animation and timing.
5. **Saved themes** — create, apply, edit, duplicate, export, delete and appearance-code import.

The active panel is local UI state. Switching panels does not alter the draft or discard edits. Existing controls continue to call the same appearance `onChange` handler.

The tab strip supports mouse, keyboard focus, Left/Right navigation, Home and End. Each tab has a linked tab panel and the inactive panel is removed from keyboard navigation using its native hidden state.

## 2. Existing contracts retained

This phase deliberately reorganises existing functionality rather than adding new product capabilities.

### Appearance and preview

- The same `ProfileContent.appearance` shape remains the source of truth.
- The current draft still flows through `useDraftEditor`.
- The existing `ProfileCard` remains the live preview and public renderer.
- Background media references remain private media references; saved themes and appearance codes continue to exclude private background/video/cursor IDs.
- Per-link designs remain keyed by canonical destination URL, not visual list position.
- Existing reduced-motion handling is unchanged.

### Entitlements and validation

- Existing Free / Plus / Pro / Studio tier labels and disabled options are retained.
- The client still uses `profileDesignerFeaturesAllowed` to identify settings that need a plan upgrade.
- The Reset locked options action still calls `resetLockedProfileDesignerOptions`.
- Existing saved-theme Server Actions continue to verify the current plan, allowed appearance, advanced effect access and saved-theme quota before writing.
- No client-side control is treated as the security boundary. The existing server and database checks remain authoritative.

### Saved themes and appearance codes

- Account-owned saved themes still use `listMyProfileThemes`, `saveMyProfileTheme` and `deleteMyProfileTheme`.
- Existing duplicate, edit, export and delete actions remain available.
- Appearance export remains version 2; import compatibility remains unchanged.
- The saved-theme panel now displays a loading state while its initial list and quota requests resolve, instead of immediately showing an empty-state message.

## 3. Repository-state clarification

The Phase 0 audit called out a stale Advanced Profile Designer guide that still referred to a feature branch and an outdated migration filename.

A read-only repository check against the Studio 2.0 base commit confirmed that the following were already in the main baseline:

- `src/components/advanced-profile-designer.tsx`
- `src/lib/profile-designer.ts`
- `src/app/studio/profile-theme-actions.ts`
- `tests/profile-designer.test.ts`
- `supabase/migrations/20261129040027_profile_designer.sql`

The focused guide and feature ledger now describe the repository state accurately. This is **not** confirmation that the connected production project has applied the migration or that all hosted flows have been accepted. Those provider/release facts must be confirmed separately.

## 4. Files changed

| File | Change |
|---|---|
| `src/components/advanced-profile-designer.tsx` | Adds five accessible tabs, linked panels, arrow/Home/End keyboard navigation, and initial saved-theme loading feedback |
| `src/app/studio/studio-design-phase4.css` | Adds panel navigation, active states, fieldset and theme-list styling, responsive breakpoints and reduced-motion treatment |
| `src/app/studio/layout.tsx` | Loads the Phase 4 styling after the Phase 3 builder styling |
| `tests/studio-visual-overhaul.test.ts` | Adds source-level coverage for panel roles, tab navigation, existing tier/theme contracts and responsive styling |
| `docs/profile-designer.md` | Corrects the migration filename and clarifies repository implementation versus hosted acceptance |
| `docs/feature-ledger.md` | Refreshes the designer's source/verification status |
| `docs/studio-2.0-phase4-implementation.md` | This implementation and acceptance record |
| `docs/README.md` | Adds the Phase 4 guide to the documentation index |

No migration file was edited or added.

## 5. Explicitly unchanged

- No new appearance JSON keys, enums, profile columns or schema changes.
- No Supabase migration, table, function, trigger, RLS policy, grant, Auth setting or Storage policy changed.
- No production Supabase reads or writes were performed as part of this phase.
- No new Server Action, RPC or entitlement rule was introduced.
- No change to saved-theme ownership, tier limits or the exclusion of private media identifiers.
- No change to the profile draft, save, autosave, revision conflict, undo/redo or publication lifecycle.
- No change to public profile rendering or analytics.
- No change to Stripe products, prices, checkout, webhooks or billing.
- No merge into `main`, pull request creation or Render deployment.

## 6. Validation status

Regression assertions were added for:
- all five Advanced Profile Designer tabs and linked panels;
- keyboard navigation affordances;
- existing entitlement helper and reset path;
- existing saved-theme list/save/export/import flows;
- existing server-side tier and quota enforcement;
- responsive tab layouts and reduced-motion styling;
- additive stylesheet loading after the Page Builder layer.

The GitHub repository connector does not provide a local working tree or package execution environment. The tests, lint, typecheck, build and browser suite have **not** been executed. The presence of test assertions is not equivalent to passing CI.

Required validation before acceptance:

- `npm run audit`
- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run test:e2e` with the disposable local Supabase test environment
- Full five-shard pull-request CI
- Manual appearance-tab interaction and preview review at 320px, 360px, 390px, 768px, 1024px and desktop widths
- Manual review of saved-theme empty/loading states, plan lock states and Reset locked options
- Separate hosted migration/release verification before any claim of production availability

## 7. Phase 4 acceptance checklist

- [x] Continue on the existing Studio 2.0 feature branch.
- [x] Group the existing designer into Avatar, Background, Links, Motion and Saved themes panels.
- [x] Add keyboard-operable tab navigation with linked panel semantics.
- [x] Keep inactive panels out of the keyboard interaction flow.
- [x] Preserve existing appearance fields and `onChange` behaviour.
- [x] Preserve existing client and server entitlement checks.
- [x] Preserve saved-theme ownership, limits and private-media exclusions.
- [x] Add initial saved-theme loading feedback.
- [x] Add responsive styling and reduced-motion treatment.
- [x] Add source-level regression assertions.
- [x] Correct the focused guide's migration filename and repository-state caveat.
- [ ] Execute automated tests, lint, typecheck and production build.
- [ ] Complete full browser CI and manual visual/interaction review.
- [ ] Verify hosted migration/release state separately.

Phase 5 may continue on this same feature branch after Phase 4 code review. Production Supabase changes, merging and deployment remain out of scope unless separately and explicitly requested.
