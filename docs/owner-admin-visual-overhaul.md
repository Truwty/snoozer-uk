# Snoozer Owner control centre refresh

Status: Phase 6 implementation  
Working branch: `feature/snoozer-visual-overhaul`

## Scope

Phase 6 refreshes the shared Owner administration shell and the common visual language across the existing Owner pages.

Included:
- Persistent desktop Owner navigation rail
- Route-aware active navigation with `aria-current="page"`
- Responsive compact navigation for tablet and mobile
- Owner access context and return-to-Studio link
- Shared page headings, cards, panels, buttons, forms, feedback states and table presentation
- Responsive metrics, profile/user inventory, moderation, gift-link and discovery layouts
- Safer horizontal scrolling for wide audit and inventory tables
- Explicit navigation entry for the existing Owner Badges page

The navigation retains the existing Owner destinations and adds the previously unlisted `/owner/badges` destination.

## Security and behaviour

The existing server-side `requireOwner()` gate remains in the shared Owner layout. The Owner registry RPC and AAL2 checks are unchanged.

No Owner Server Actions, RPC calls, database migrations, privacy-erasure controls, moderation operations, account restriction logic, provider bans, audit logging, email dispatch, Stripe handling or storage operations were modified.

High-risk actions remain subject to the existing rules and confirmations. This phase adds no alternate route around those controls.

## Responsive and accessibility treatment

The desktop layout uses a fixed-width, independently scrollable navigation rail. At smaller widths the navigation becomes a horizontally scrollable header with clear section labels. Active destinations are programmatically marked. Tables scroll horizontally within their own containers rather than clipping the page. Long identifiers and reasons can wrap safely.

Reduced-motion preferences are respected.

## Files changed

- `src/components/owner-navigation.tsx`
- `src/app/owner/layout.tsx`
- `src/app/owner/owner-refresh.css`
- `tests/owner-admin-experience.test.ts`

## Verification

The new source-level regression suite checks:
- The shared Owner access gate
- Every Owner navigation destination, including Badges
- Existing role/MFA checks for sensitive user controls
- Existing privacy-erasure preflight, moderation and settings operations
- Existing system, gift, discovery and audit wiring
- Responsive CSS and reduced-motion rules

The test file has been added but requires execution with the repository test suite. A full build and browser checks at desktop, tablet and narrow-phone widths remain release gates.

## Current navigation status

**Updated 1 December 2026:** the legacy Owner Badges destination described in this historical visual-overhaul document has since been retired as part of the badge-system replacement. It is no longer linked from Owner navigation, and its compatibility route redirects to the Owner overview. The replacement Owner badge administration interface belongs to the new achievement programme and is not yet implemented.

## Release constraints

No main-branch merge, Render deployment, database migration, moderation action, privacy fulfilment or other production data operation is part of this phase.
