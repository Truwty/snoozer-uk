# Snoozer design system

**Reviewed:** 2 December 2026

This guide defines the shared visual rules for the current application. It is a product design reference, not a record of the historical visual-overhaul phases.

## Source of truth

- Design tokens: src/app/tokens.css.
- Shared primitives and base components: src/app/design-system.css.
- Studio shell and route-family styles: src/app/studio/ and the Studio-specific imports.
- Public profile rendering: the shared profile card/renderer and its scoped styles.
- Owner pages: the shared Owner shell and component styles.

When changing a visual token, search for existing usage before adding a second token with the same purpose. Do not introduce a one-off design language on a route that should use the shared primitives.

## Visual principles

- Dark, restrained, high-contrast interface with clear hierarchy.
- Obsidian/charcoal surfaces, purposeful violet accents and a restrained success green.
- Avoid excessive gradients, glow, nested cards and decorative borders.
- Use spacing to group related content. Do not make every control a separate card.
- Keep dashboard panels readable and avoid cramped metric grids.
- Use consistent type scale, control height, icon treatment and focus states.
- Use rounded geometry only where it belongs to the current component pattern; do not turn every container into a pill or card.

## Interaction and accessibility

- Every action must have a visible and programmatic name.
- Provide visible keyboard focus and correct selected/current/expanded semantics.
- Do not rely on colour alone to indicate status, validation or ranking.
- Respect prefers-reduced-motion. Animation must not block navigation or core interaction.
- Use semantic headings, labels, forms, tables and landmarks.
- Long URLs, usernames and identifiers must wrap or use a labelled local scroll area; never hide global overflow to conceal layout defects.
- Keep dialogs, popovers and disclosure panels within the viewport. Expanding profile content must not force page-wide horizontal overflow or break adjacent layout.

## Responsive behaviour

- Design from narrow mobile widths upwards.
- Navigation may collapse or scroll locally, but key actions must remain discoverable and keyboard accessible.
- Multi-column editor layouts must reduce columns before content becomes clipped.
- Tables should scroll within their own containers rather than stretching the page.
- Profile media and provider embeds must preserve intrinsic proportions and have usable minimum widths.

## Motion and performance

Use motion to communicate state or continuity, not as decoration for every element. Avoid repeated layout thrashing, oversized blur surfaces and expensive full-page effects. Defer third-party embeds until the visitor explicitly requests them where the provider integration requires consent.

## Change checklist

1. Reuse the current tokens and component styles.
2. Check desktop, tablet and narrow-phone widths.
3. Check keyboard navigation, focus visibility, labels and screen-reader states.
4. Check reduced motion and high zoom.
5. Confirm loading, empty, success, validation and failure states.
6. Run lint, typecheck, unit/database tests, production build and relevant Playwright journeys.
7. Update the focused feature documentation when interaction or visual behaviour changes.
