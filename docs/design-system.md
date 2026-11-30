# Snoozer V2 design system

Status: Phases 1–9 complete; final visual-overhaul release pass recorded  
Branch: `feature/snoozer-visual-overhaul`  
Direction: dark obsidian, Snoozer lime and lagoon accents, restrained motion.

## Principles

1. Dark-first surfaces with clear elevation. Use the canvas, surface and raised-surface tokens rather than introducing one-off near-black values.
2. Snoozer lime is the primary action colour. Lagoon is a supporting brand accent, not a competing primary action colour.
3. Borders are quiet by default. Stronger borders are reserved for focus, selected and interactive states.
4. Corners are deliberately controlled: 4px small details, 6px chips, 8px controls, 12px cards and 16px floating panels. Use pill corners only for status dots and explicitly pill-shaped controls.
5. Use the system font stack. Do not add a remote font dependency for the visual foundation.
6. Motion is restrained and must respect `prefers-reduced-motion`.
7. Every flex/grid child that can contain user content must be allowed to shrink. Apply `min-width: 0`, `overflow-wrap: anywhere` or a suitable local scrolling region where appropriate.
8. A visual state must accurately reflect the underlying action state. Never add fake loading, saved, connected or success states.

## Core tokens

The canonical token definitions live in `src/app/tokens.css`.

- Colours: `--sz-color-canvas`, `--sz-color-surface`, `--sz-color-surface-raised`, `--sz-color-text`, `--sz-color-text-muted`, `--sz-color-border`, `--sz-color-accent`, plus success, warning, danger and info tokens.
- Typography: `--sz-font-*`, `--sz-line-*`, `--sz-weight-*` and `--sz-tracking-*`.
- Spacing: `--sz-space-1` through `--sz-space-20`, on a four-pixel base scale.
- Shape: `--sz-radius-*`.
- Elevation: `--sz-shadow-*`.
- Motion and controls: `--sz-motion-*` and `--sz-control-height-*`.
- Layout: `--sz-page-width`, `--sz-reading-width`, `--sz-sidebar-width` and `--sz-content-gutter`.

Legacy variables are intentionally retained as compatibility aliases while routes are migrated. Public profile theme tokens (Midnight, Lagoon and Daybreak), profile appearance settings and stored user customisation values must not be overwritten by the global application palette.

## Shared CSS primitives

The global stylesheet `src/app/design-system.css` is imported by the root application layout.

| Class | Purpose |
| --- | --- |
| `.sz-page-shell` | Responsive page-width container |
| `.sz-reading-width` | Constrained reading column |
| `.sz-stack`, `.sz-row` | Predictable layout primitives |
| `.sz-page-header`, `.sz-eyebrow` | Page heading hierarchy |
| `.sz-card` | Standard surface and card |
| `.sz-button` | Button base |
| `.sz-button--primary` | Primary action |
| `.sz-button--secondary` | Secondary action |
| `.sz-button--ghost` | Low-emphasis action |
| `.sz-button--danger` | Destructive action |
| `.sz-icon-button` | Compact icon action |
| `.sz-field`, `.sz-control` | Form field and control |
| `.sz-help`, `.sz-error` | Field help and validation |
| `.sz-badge` | Compact status label |
| `.sz-empty-state` | Empty and no-results states |
| `.sz-stat-card` | Metric summary |
| `.sz-scroll-region` | Intentionally scrollable wide content |
| `.sz-progress` | Native progress presentation |
| `.sz-sr-only` | Visually hidden accessible text |

Existing component exports in `src/components/ui.tsx` retain their public props and legacy class names while adopting the namespaced primitives. New components should use these primitives rather than inventing another control style.

## Interaction contract

- Controls must have an accessible name and a visible keyboard focus state.
- Minimum standard control height is 44px; 36px is reserved for compact secondary controls where the context supports it.
- Disabled controls must be genuinely disabled where the operation is unavailable, not merely styled as disabled.
- Destructive actions must be visually distinct and use the existing confirmation/authorisation flow.
- Loading and success indicators must be driven by the real operation state.
- Error text must explain the issue and preserve the user's entered data where possible.
- Hover styling is supplementary; no function may depend on hover alone.
- Reduced-motion preferences must be respected.

## Responsive and clipping contract

- Test at 320, 360, 390, 430, 768, 1024, 1366, 1440, 1920 and 2560 CSS pixels wide.
- Use `min-width: 0` on shrinking grid/flex children.
- Use `minmax(0, 1fr)` for flexible grid tracks where content can be long.
- Allow usernames, URLs, filenames, badge labels and user-generated text to wrap or truncate intentionally.
- Use a labelled `.sz-scroll-region` for genuinely wide tables; do not hide page overflow to disguise a broken layout.
- Keep dialogs within the viewport and make their content scrollable when necessary.
- Verify mobile menus, dropdowns, tooltips and sticky actions at touch breakpoints.

## Migration rules

This foundation is additive and compatibility-first. Route redesign phases should migrate one page family at a time, replace local one-off values with shared tokens, remove obsolete overrides only after their final consumer is migrated, and add visual/functional coverage for each migrated route. Do not change database schemas, stored appearance values, authentication, permissions, billing or profile publication as part of a visual migration.
