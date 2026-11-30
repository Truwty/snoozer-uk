# Snoozer Studio visual overhaul

Status: Phase 4 implementation  
Working branch: `feature/snoozer-visual-overhaul`

## Scope

This phase refreshes the shared Studio control centre and the visual foundations used by all 24 Studio route entry points. The work is intentionally presentation-first.

Included: navigation shell, desktop sidebar collapse, mobile navigation drawer, page headings, buttons, form controls, panels, overview metrics, analytics surfaces, editor workspace, template cards, tables, settings rows, badge cards, session cards, and responsive spacing.

## Compatibility rules

- Keep existing page routes, Server Components, Server Actions, RPCs and query parameters.
- Preserve selected-profile query forwarding in sidebar links.
- Keep subscription, Stripe checkout and billing portal guards intact.
- Do not change authentication, MFA, role checks, profile publishing, revision history, analytics collection, or media upload behaviour.
- Do not add database migrations or modify stored profile appearance.
- Keep all 24 Studio route entry points.
- The new `studio-refresh.css` is imported after the existing Studio style layers so the shared presentation can be changed without rewriting route-family CSS in one pass.

## Navigation behaviour

- Desktop: existing grouped navigation with a new collapse/expand control.
- Collapsed mode: icons remain available; the expand control can be reached with keyboard focus and appears on pointer hover.
- Mobile/tablet: a menu button opens the existing navigation, account footer and help links.
- Escape closes the mobile drawer; selecting a route closes it.
- Active-page semantics and selected-profile query forwarding remain in the existing sidebar code.

## Responsive layout

The new layer includes responsive breakpoints at 76rem, 60rem, 44rem and 24rem. The editor uses three columns on wide displays, two columns with a full-width preview at intermediate widths, and a single-column workspace on small screens.

Long usernames, filenames, URLs and labels must wrap or use a labelled local scroll region. Global overflow hiding is not used to mask a layout defect.

## Verification

The test file `tests/studio-visual-overhaul.test.ts` checks stylesheet loading order, navigation semantics, preserved routes/integrations and the responsive styling contract. Full CI/build and browser viewport runs are still required before release.

## Release constraints

This phase does not merge into `main`, trigger Render, modify Supabase, or run production billing/account operations.
