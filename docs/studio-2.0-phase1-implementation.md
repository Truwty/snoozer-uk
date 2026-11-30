# Snoozer Studio 2.0 — Phase 1 implementation

**Date:** 30 November 2026  
**Status:** Phase 1 shell implementation on the dedicated feature branch  
**Branch:** `feature/snoozer-studio-2.0-phase0`  
**Base:** main at `2ac4b7dddbe8ebcb1bc9bc1fee6332233b40b467`  
**Scope:** workspace navigation, responsive shell, global navigation search and regression coverage

## 1. Outcome

Phase 1 introduces the first Studio 2.0 information architecture without moving, removing or replacing existing Studio routes or handlers.

The new shell has five creator workspaces:

1. Dashboard
2. Build
3. Grow
4. Manage
5. Account

A context toolbar now sits above the current page content. It displays the current route's workspace and destination, keeps Studio search visible at desktop and mobile sizes, and exposes the existing published profile when available.

The legacy profile editor remains the editor. Builder, Customize, Links, Widgets and Profile Settings continue to use their existing routes and shared editor implementation.

## 2. Navigation map

| Workspace | Destination | Existing route |
|---|---|---|
| Dashboard | Overview | `/studio` |
| Build | Page Builder | `/studio/builder` |
| Build | Appearance | `/studio/customize` |
| Build | Links | `/studio/links` |
| Build | Widgets | `/studio/widgets` |
| Build | Templates | `/studio/templates` |
| Grow | Analytics | `/studio/analytics` |
| Grow | Discover | `/studio/discovery` |
| Grow | Referrals | `/studio/growth` |
| Grow | Badges | `/studio/badges` |
| Manage | Media Library | `/studio/image-host` |
| Manage | Publish History | `/studio/history` |
| Manage | Discord Presence | `/studio/discord` |
| Manage | Spotify Embeds | `/studio/spotify` |
| Manage | Profile Settings | `/studio/settings` |
| Manage | Guestbook Moderation | `/studio/widgets/guestbook` |
| Account | Plan & Usage | `/studio/plan` |
| Account | Account Settings | `/studio/account` |

### Contextual and restricted routes

These paths remain available but are not primary navigation items:

| Route | Treatment |
|---|---|
| `/studio/history/[revision]` | Contextual publication preview from Publish History |
| `/studio/templates/preview` | Contextual preview from Templates |
| `/studio/plan/gifts` | Conditional gift workflow under Plan & Usage |
| `/studio/billing-diagnostics` | Staff-restricted diagnostics |
| `/studio/gallery` | Compatibility redirect to the existing Customize route |
| `/studio/gallery/folders` | Compatibility redirect to the existing Customize route |

This mapping is encoded in `src/lib/studio-navigation.ts` as both the visible navigation groups and `studioUtilityRoutes`. The tests assert that all 24 current Studio route page files remain present and that the six utility routes are not promoted into the primary creator menu.

## 3. Shell changes

### Grouped sidebar
- Five labelled groups replace the old Account/Main split.
- Each group can be expanded or collapsed independently.
- Desktop collapse keeps the group and destination icons available.
- The active route retains the existing visible active treatment and `aria-current="page"`.
- The profile context is preserved in internal Studio links.
- Existing mobile drawer open/close and Escape-to-close/focus-return behaviour is retained.
- Help Centre, the public page shortcut, QR share and account menu remain in the sidebar footer.

### Context toolbar
- Adds a route-derived breadcrumb: Studio / workspace / current destination.
- Shows the current page's group and title without replacing the page's own heading.
- Moves the single command-palette instance from the hidden mobile drawer into an always-visible toolbar.
- Keeps the published-page shortcut when a published default profile is available.
- Uses the current `profile` query parameter on the Studio breadcrumb, preserving profile selection context.

### Command palette
- Searches all visible navigation items across the five groups.
- Searches group labels, feature labels, keywords, descriptions and route paths.
- Retains direct account/security actions such as MFA, sessions, identity connections and email preferences.
- Keeps Ctrl/Cmd+K, arrow-key navigation, Enter activation, Escape close and focus restoration.
- Uses the same profile-aware URL helper as the sidebar.

### Shared URL helper
`withStudioProfile` in `src/lib/studio-navigation.ts` preserves existing query parameters and hash fragments while setting the selected profile id exactly once. This avoids duplicate `profile` query strings when navigating from deep account links.

## 4. Visual and responsive implementation

The new shell is an additive layer in `src/app/studio/studio-shell-v2.css`, imported after the established `studio-refresh.css`. It reuses the existing Snoozer V2 tokens already declared in `src/app/tokens.css` and the visual language of the Studio refresh.

It does not create new global colour tokens, add remote fonts, modify profile theme data or alter public profile CSS.

The toolbar has separate desktop, tablet and narrow-phone arrangements. The search action remains available at narrow widths; its text and keyboard hint compact to an icon control, while the published-page action becomes a compact external-link control. The existing sidebar becomes a mobile drawer at the established 60rem breakpoint.

Reduced-motion preferences are explicitly respected.

## 5. Reference review

The information architecture takes organisational cues from the current public product documentation, not copied implementation:

- Haunt's 17 November 2026 dashboard update describes a two-level sidebar with grouped sections and related pages. Snoozer uses that grouping principle while retaining route compatibility and its own existing editor model: https://haunt.gg/changelog
- Guns.lol's customization guide documents separate asset upload and general profile-customization work areas. Snoozer reflects that separation with Build and Manage workspaces while keeping its own plan, entitlement and media rules: https://help.guns.lol/getting-started/customization

The Phase 1 scope deliberately does not adopt Haunt's page-tab/beta Live Editor behaviours or Guns.lol's product-specific premium flows. Those would require separate product and technical decisions.

## 6. Files changed

| File | Change |
|---|---|
| `src/lib/studio-navigation.ts` | Five-group navigation model, utility-route registry, active route matcher, profile-aware URL helper and full-feature search |
| `src/components/studio-sidebar.tsx` | Grouped navigation, group controls, active-route state and selected-profile preservation |
| `src/components/studio-command-palette.tsx` | Searches the new grouped model and shares the profile-aware URL helper |
| `src/components/studio-topbar.tsx` | New route-context toolbar and live-page shortcut |
| `src/app/studio/layout.tsx` | Mounts the shared toolbar and additive Phase 1 stylesheet |
| `src/app/studio/studio-shell-v2.css` | Grouped shell, toolbar and responsive styling |
| `tests/studio-navigation.test.ts` | Five groups, all routes, utility visibility, nested matching, query/hash preservation and feature search |
| `tests/studio-visual-overhaul.test.ts` | Toolbar, grouped shell, route inventory and existing handler-preservation assertions |

## 7. Explicitly unchanged

- All 24 Studio route page files and their route semantics.
- `StudioEditorPage`, `Editor`, `use-draft-editor` and the shared `ProfileCard`.
- Autosave, undo/redo, optimistic revision checks, conflict recovery and before-unload warning.
- Server Actions, RPC signatures, profile schemas and database ownership checks.
- Profile publication, unpublish, history, restore and scheduled publication behaviour.
- Media upload, asset processing, folders, storage limits and Image Host payment checks.
- Plan and entitlement enforcement, LIVE Stripe settings, prices, checkout and webhooks.
- Auth, identity links, MFA, sessions, recovery codes and privacy fulfilment.
- Analytics collection, retention, CSV export and consent/privacy methodology.
- Discord Presence readiness and public display controls.
- Supabase migrations, schema, RLS, functions, grants, Storage policies and Auth settings.
- Render service configuration or deployment state.

No database migration is required for Phase 1. No Supabase write was made.

## 8. Testing and validation status

Updated automated coverage:
- `tests/studio-navigation.test.ts`
- `tests/studio-visual-overhaul.test.ts`
- Existing `tests/visual-overhaul-regression.test.ts` continues to cover mobile drawer closure, Escape and focus restoration.

The repository CI workflow runs on pull requests and on main pushes; feature-branch pushes alone do not trigger it. No PR was created for this phase, and no local checkout/test environment was available through the repository connector. Therefore these tests are authored but **not yet executed**.

Required next validation:
- npm run lint
- npm run typecheck
- npm test
- npm run build
- npm run test:e2e using the disposable local test stack
- Full PR CI with all five browser shards
- Visual review at 320px, 375px, 768px, 1024px and desktop widths

Do not mark Phase 1 as CI-passing until these checks have run against the latest branch head.

## 9. Known boundary

The shell preserves the existing `profile` query-string context, but it does not add a new profile-switching control. The current layout only resolves the default draft at the server shell level, and the audited route/API surface does not expose a safe owned-profile selector contract to this client component. A true profile selector should be implemented only after an owner-scoped list contract is identified and tested; it must not infer profile access from an arbitrary UUID in the URL.

## 10. Phase 1 acceptance checklist

- [x] Five workspace navigation groups.
- [x] All 18 ordinary creator destinations mapped to existing routes.
- [x] Six contextual, conditional, redirect or staff-only routes explicitly catalogued.
- [x] Existing Studio URLs remain unchanged.
- [x] Selected profile context preserved in sidebar, command palette and breadcrumb.
- [x] Global command palette available from the topbar on mobile.
- [x] Collapsible groups and desktop sidebar.
- [x] Existing mobile drawer and keyboard focus behaviour retained.
- [x] Additive stylesheet uses the existing V2 design foundation.
- [x] Navigation and shell regression tests updated.
- [x] Documentation index updated.
- [ ] Execute lint, typecheck, unit, build and browser tests.
- [ ] Complete visual review on desktop, tablet and mobile.

Phase 1 is ready for code-level review. Phase 2 should address the dashboard/overview experience and profile-context selection only after a supported owner-scoped profile-list contract is confirmed.
