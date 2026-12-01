# Snoozer Studio 2.0 — Phase 7 implementation

**Date:** 30 November 2026  
**Status:** Widget Manager and Guestbook moderation UX implemented on the Studio 2.0 feature branch  
**Branch:** `feature/snoozer-studio-2.0-phase0`  
**Scope:** focused widget configuration panels, readiness summaries, accessible tab navigation, and Guestbook queue filtering/search

## 1. Outcome

Phase 7 improves the existing Widgets editor and owner Guestbook moderation page. The four existing widget definitions remain unchanged: Guestbook, Testimonials, Poll and FAQ.

The configuration editor is now a focused workspace. It shows the existing widget order, surfaces configuration readiness and item counts, and displays one widget's detailed settings at a time. The moderation queue now supports status filtering and text search, with counts explicitly limited to the latest 100 records returned by the existing RPC.

No new widget type, persistence path, database contract or public-profile rendering behaviour was introduced.

## 2. Widget Manager

### Four focused configuration panels

The previous long stacked form is now organised into four selectable panels:
- **Guestbook** — heading, description, approval-cap setting and submission-open setting.
- **Testimonials** — creator-curated quotes, authors and optional role descriptions.
- **Poll** — question, options, close time, voting state and result visibility.
- **FAQ** — question and answer pairs.

The tab strip follows the existing configured display order. It uses the accessible tab pattern with roving tab focus, Left/Right Arrow navigation and Home/End shortcuts. All four tabpanel targets remain mounted so each tab's `aria-controls` target is present; inactive fieldsets are hidden and disabled so their required controls do not block form submission. Switching panels does not discard changes because each panel remains controlled by the current `ProfileWidgets` value owned by the existing editor.

### Readiness and item summaries

Each widget tab displays a local summary:
- disabled widgets are marked **Off**;
- Testimonials and FAQ report **Ready** only when at least one complete item exists;
- Poll reports **Ready** only when the question and two to six distinct, non-empty choices meet the current validation rules;
- incomplete enabled widgets are labelled **Needs content** or **Needs setup**;
- Guestbook shows its configured state and intake setting without claiming that messages are visible before moderation.

These indicators are advisory summaries derived from the existing draft; the server-side Zod schema and save path remain authoritative.

### Display order

The existing Move up / Move down controls remain the only ordering mechanism. They continue editing the same four-entry `widgets.order` array. The order is still part of the profile's existing data contract.

### Guestbook visibility and moderation note

The existing public renderer shows widgets only when the profile layout includes its Widgets item. During the click-to-enter screen it hides the widget area; after the visitor enters, the configured widgets render and Guestbook submissions go through owner moderation. The editor and moderation page now explain these conditions.

## 3. Guestbook moderation queue

The moderation page now provides:
- a profile-aware heading and direct return links to Widget settings and Page Builder;
- a concise explanation of when the public Guestbook is shown;
- counts for pending, approved, rejected and all loaded entries;
- status filtering for All / Pending / Approved / Rejected;
- case-insensitive search across sender display name and message body;
- distinct empty states for a genuinely empty queue and a filter with no matches.

The existing `owner_guestbook_queue` RPC is still called with the selected owner profile and its existing 100-entry limit. Counts and filters explicitly describe this as the **latest 100 maximum**, not a lifetime total or a paginated full queue.

The approval, rejection and delete forms still call the existing `moderateGuestbookEntry` and `deleteGuestbookEntry` Server Actions. The success message now says a message was moved to the approved queue rather than implying that approval alone changes a public page.

## 4. Existing contracts preserved

Phase 7 retains:
- the existing `ProfileWidgets` Zod schema and version;
- the four existing widget keys and unique ordering positions;
- the Guestbook submission-open, heading, description and max-entry settings;
- Testimonials and FAQ item caps and required fields;
- Poll option validation and the existing poll-ID reset when the question or options change;
- the existing profile draft autosave, revision conflict recovery and separate Publish action;
- the shared `InteractiveProfileWidgets` public renderer;
- the click-to-enter Guestbook visibility behaviour;
- the owner-scoped Guestbook queue RPC and moderation Server Actions.

The Guestbook count is based on the queue response, not a new aggregate query. No visitor-level analytics or new data collection was added.

## 5. Responsive styling and accessibility

The Phase 7 stylesheet is scoped to the Studio main content and Guestbook moderation page. It styles the widget tabs, readiness states, display-order card, configuration panel, moderation notice, queue summary, search/filter controls and message rows.

Widget tabs expose `role=tablist`, `role=tab`, `aria-selected` and `aria-controls`, with associated labelled tabpanels. Keyboard users can navigate the tab strip using Left/Right Arrow, Home and End. Moderation filters use labelled native controls, and message content remains plain escaped React text.

The layout adapts to narrow screens and includes a reduced-motion rule.

## 6. Files changed

| File | Change |
|---|---|
| `src/components/profile-widgets-editor.tsx` | Converts the long widget settings stack into focused panels with readiness summaries and accessible tabs |
| `src/app/studio/widgets/guestbook/page.tsx` | Adds selected-profile context, latest-100 summaries, status filters and sender/message search |
| `src/app/studio/studio-widgets-phase7.css` | Adds responsive Widget Manager and moderation styling |
| `src/app/studio/layout.tsx` | Loads Phase 7 styling after the Phase 6 layer |
| `tests/studio-widget-manager-phase7.test.ts` | Adds source-regression assertions for tabs, readiness, preserved data contracts and moderation filters |
| `docs/studio-2.0-phase7-implementation.md` | This implementation and acceptance record |
| `docs/README.md` | Adds the Phase 7 guide to the documentation index |
| `docs/studio-2.0-preservation-matrix.md` | Corrects the Guestbook preservation note to match the existing public renderer and layout gate |
| `docs/studio-2.0-phase0-audit.md` | Reconciles the earlier Guestbook observation with the source-level click-to-enter and Widgets-layout conditions |

## 7. Explicitly unchanged

- No Supabase migration, SQL, table, view, function, trigger, RLS policy, grant, Auth setting or Storage policy changed.
- No production Supabase user/profile data was read or written for this phase.
- No new RPC, database schema, widget type, Server Action or entitlement rule was introduced.
- No change to the widget Zod schema, public renderer, Guestbook visibility gate, poll voting identity or moderation ownership checks. The preservation matrix wording was corrected to describe the existing Widgets layout item and click-to-enter gate.
- No change to profile autosave, revision conflict handling, undo/redo, publication snapshots or live publishing.
- No change to Stripe products, prices, checkout, webhooks or billing.
- No merge into `main`, pull request creation or Render deployment.

## 8. Validation status

A Vitest source-regression file was added to check:
- accessible tabs for all four existing widgets and keyboard navigation;
- readiness and capacity summaries;
- the existing public Guestbook click-to-enter gate;
- unchanged poll-ID reset, content update and order mechanisms;
- the existing owner queue RPC, latest-100 cap, status filter and search;
- existing moderation Server Actions and selected-profile context;
- Phase 7 stylesheet ordering, responsive breakpoints and reduced-motion support.

The GitHub repository connection does not provide a local working tree or package execution environment. The new tests and the wider suite have **not** been executed. Lint, typecheck, build and browser acceptance have also not been run. No CI run is claimed.

Required validation before acceptance:
- `npm run audit`
- `npm run lint`
- `npm run typecheck`
- `npm test`
- `npm run build`
- `npm run test:e2e` against the disposable local Supabase environment
- Full five-shard pull-request CI
- Manual review of widget tab keyboard navigation, readiness labels, editing and ordering, plus Guestbook moderation filters, search, approve, reject and delete at desktop/tablet/mobile widths

## 9. Phase 7 acceptance checklist

- [x] Continue on the existing Studio 2.0 feature branch.
- [x] Replace the long widget settings stack with four focused configuration panels.
- [x] Add accessible tab navigation and keyboard shortcuts.
- [x] Add readiness and item-count summaries for the existing widget data.
- [x] Retain the existing four-widget display-order controls.
- [x] Explain the existing Guestbook Widgets-layout and click-to-enter visibility behaviour accurately.
- [x] Correct the preservation matrix and Phase 0 audit wording to match the current source renderer.
- [x] Add Guestbook queue status filters and sender/message search.
- [x] Label summary counts as based on the latest 100 loaded entries.
- [x] Preserve the owner queue RPC and existing moderation actions.
- [x] Add responsive and reduced-motion styling.
- [x] Add source-regression tests.
- [ ] Execute unit/source tests, lint, typecheck and build.
- [ ] Execute browser tests and complete manual interaction acceptance.

Phase 8 may continue on this same feature branch after Phase 7 code review. Production Supabase changes, merging and deployment remain outside the phase unless separately and explicitly requested.
