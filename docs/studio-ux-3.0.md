# Studio UX 3.0

**Status:** Implemented on `feature/studio-ux-3-0-20261206`; release evidence is recorded after CI, migration application and production deployment.

Studio UX 3.0 improves the existing Studio experience without replacing its profile editor, revision-checked save flow or shared public-profile renderer.

## Autosave and Undo

The editor continues to debounce valid draft saves by one second, keeping draft saving separate from publishing. Consecutive edits made within a 700ms grouping window now share one undo snapshot, so normal typing can be undone as one meaningful action. Undo and redo remain local to the editor session and clear the redo path when a new edit is made. The editor reports saving, unsaved, conflict and last confirmed save time; failed saves retain their existing recovery path.

## Live preview

The same `ProfileCard` renderer continues to power Studio preview and public profiles. Preview width options are Desktop, Tablet (768px), Mobile (375px) and Small mobile (320px). Preview interactions remain editor-only; visitor submissions and publication are not triggered by previewing.

## Theme access

Studio's Design panel links directly to the existing first-party theme library. It retains 144 existing design variants, existing template preview/apply actions, account-owned saved themes, existing Free/Plus/Pro/Studio theme limits and portable-appearance rules. Applying a theme changes the draft appearance only; the established preservation rules for identity, links, sections, blocks, widgets and private media remain in force.

## Drag-and-drop

The existing pointer/touch reorder logic and ordered page-layout model remain in use. Drag handles are clearer, touch interactions retain a non-drag alternative, and the existing Move Up/Move Down controls remain available for keyboard and pointer users. Reordering continues through the ordinary draft save and revision-conflict flow.

## First-time setup assistant

The Studio overview shows the setup assistant only for a fresh, unpublished profile (revision 0 or 1) or where a progress record already exists. Existing profiles without onboarding progress are not enrolled automatically. The five guide steps link to the existing theme library, avatar/customisation, profile details, social links and Page Builder. The final step never publishes automatically.

Progress is stored in `snoozer.profile_onboarding_progress`, keyed by account owner and profile. Row-level security is enabled and direct table access is revoked. Authenticated security-definer functions resolve `auth.uid()`, verify ownership of the profile and expose only the caller's progress. The guide can be paused and resumed, and completed/dismissed state survives reloads. It stores no profile content, media identifiers, marketing preferences or billing data.

## Database and payment boundaries

The onboarding migration is additive. It does not alter profile draft/publication tables, profile revisions, appearance validators, entitlement catalogues, plan versions, Stripe products/prices, Checkout, webhooks, subscriptions or payment records. Existing theme entitlement checks remain in the application and database.

## Verification

- `tests/studio-undo-history.test.ts`: undo grouping window, separate edits and history cap.
- `tests/studio-ux-3.0.test.ts`: database ownership boundaries, onboarding lifecycle, preview options, existing autosave/conflict recovery and billing separation.
- `e2e/studio-ux-3.0.spec.ts`: first-time onboarding, pause/resume, profile draft remains unpublished, tablet preview and direct theme-library access.
- The full repository suite and all CI Playwright shards remain release gates.
