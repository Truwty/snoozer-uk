# Advanced Profile Designer

**Introduced:** 29 November 2026  
**Scope:** Avatar frames, background adjustments, per-link presentation, entrance animations and account-owned appearance themes.

The designer source, entitlement helpers, saved-theme actions, automated tests and migration are present in the main baseline and in the Studio 2.0 feature branch. This records implementation in the repository; it does **not** establish that a particular hosted Supabase project has applied the migration or that the full feature has passed hosted acceptance. Verify the current release, CI and project migration history before describing it as live.

## Studio entry point

The Advanced Profile Designer is part of Studio → Customize → Design. It uses the shared `ProfileCard` renderer, so supported changes are shown in the Studio preview and on the published profile. Existing image/video uploads, audio, custom cursor assets, profile sections, blocks, widgets, analytics and publication controls remain separate.

All settings are stored in the existing profile `appearance` JSON snapshot. The normal revision-checked profile save and publication flow continues to manage drafts, publishes and history. Old profiles without the new keys use the existing appearance defaults.

## Avatar frames

The avatar frame wraps the existing avatar image (or fallback initial) without editing the uploaded media. Options include minimal, double ring, neon, gradient, orbit, chrome, glass, pulse, holographic, royal, cyber and eclipse. Owners can tune ring colours, width, glow and motion.

The frame uses the same identity renderer in Studio and on public pages. Reduced-motion preferences disable decorative frame movement.

## Background adjustments

The editor adjusts the existing selected image or silent video; it does not upload a second background asset. Available controls are zoom, horizontal/vertical position, brightness, contrast, saturation, overlay colour/opacity, blur and fit. The image layer is separate from profile content, so avatar, text, social icons and link buttons are not filtered.

The selected background image/video remains a private media reference in the existing appearance model. It is deliberately excluded from saved theme objects and copy/paste appearance codes. This prevents one profile's private media identifier from being applied to another profile.

## Custom link design

Link designs are associated with the full link destination URL, not the current list position. Reordering links therefore does not move a design to a different destination. The same style is available to recognised social-icon links and text buttons.

Supported controls include solid, outline, minimal, glass, gradient and neon presentation; square, soft and pill shapes; background/text/border colours; border thickness; shadow; and hover motion. The existing destination, URL validation, safe-link policy, external-link attributes, analytics markers and drag ordering remain unchanged.

When a link is removed, its old design reference is harmless because it is not rendered unless a link with that destination exists. Profile saves can prune orphaned references as a future maintenance improvement.

## Entrance animation builder

Animations target the avatar, username, biography, social icons, text links, sections, blocks and widgets. Effects include fade, rise, slide, zoom, blur, flip, bounce and glitch. The editor controls duration, initial delay, stagger and easing. The animations run once when the profile loads; they do not replace scroll reveal.

The public renderer uses CSS keyframes and does not keep content hidden as a JavaScript dependency. `prefers-reduced-motion: reduce` disables entrance and frame motion. Content remains visible when motion is reduced or unavailable.

## Saved themes and appearance codes

Saved themes belong to the signed-in account, not an individual public profile. The owner can create, apply, edit, duplicate, export and delete themes. Plan limits are:

| Plan | Saved themes |
| --- | ---: |
| Free | 1 |
| Plus | 5 |
| Pro | 20 |
| Studio | 50 |

Applying a saved theme changes the draft's theme and portable appearance tokens while retaining the current profile's background image, background video and custom cursor. Those private media IDs are not stored in saved themes.

Appearance transfer now exports version 2 codes. Import continues to accept version 1 codes, but does not restore a cursor media ID from an imported code. Codes never include profile content or private uploaded media identifiers.

## Plan access

Access is enforced at three layers:

1. Studio controls identify locked options and provide upgrade context.
2. The authenticated save action checks the verified current plan before calling `save_profile`.
3. PostgreSQL validates appearance and enforces tier access on profile writes and saved-theme RPCs.

The implementation follows the existing Free/Plus/Pro/Studio entitlement model. It does not change prices, Stripe products, payment state or subscription configuration. A public profile read rechecks the published owner tier and downgrades only options that are no longer allowed, retaining settings that remain available. Studio also provides a **Reset locked options** action so owners can clear unavailable draft settings and continue editing after a downgrade.

Current tier mapping:

- Free: minimal/static frame, positioning and basic links, basic fade entrance and one saved theme.
- Plus: double/glass frames, colour tuning, several link styles, simple animated frames, common entrance motion and five saved themes.
- Pro: neon/gradient/pulse frames, background overlay/blur, advanced link presentation, advanced motion and twenty saved themes.
- Studio: exclusive frames, extended background zoom, neon link treatment, glitch animation and fifty saved themes.

Existing Advanced Effects tier rules continue to be enforced by the existing effect catalogue and database guard.

## Database and privacy

Migration `20261129040027_profile_designer.sql` adds a version-two appearance validator that delegates unchanged legacy fields to the existing `snoozer.valid_profile_appearance` function, then validates the four new appearance keys. It replaces the draft and publication appearance constraints with the version-two validator.

Saved themes are stored in `snoozer.profile_themes`. Row-level security is enabled and direct table access is revoked. Authenticated security-definer RPCs resolve the verified user on the server, apply the account's current entitlement and restrict list/update/delete operations to that owner. Saved themes exclude background image/video and cursor identifiers.

No user-supplied CSS, HTML, JavaScript or executable animation payloads are accepted. New settings are bounded JSON tokens and enums. Do not place private media URLs, arbitrary content or subscription details in a theme name.

## Verification

Automated coverage present in the repository:

- `tests/profile-designer.test.ts`: subscription-tier rules and saved-theme slot limits.
- `tests/appearance-transfer.test.ts`: v2 export, v1 compatibility, private media exclusion and invalid codes.
- `tests/database.test.ts`: SQL validation, saved-theme limits and owner isolation using the repository's PGlite migration suite.

Before release, run the complete pipeline: dependency audit, secret scanning, ESLint, TypeScript, all Vitest and embedded PostgreSQL tests, production build and all Playwright shards. Check the final migration against the connected Supabase project and apply it only through the approved release process. No production migration, merge or deployment is performed by this feature branch.
