# Advanced Profile Designer

**Reviewed:** 4 December 2026  
**Introduced:** 29 November 2026  
**Scope:** Avatar frames, background adjustments, per-link presentation, entrance animations, visual-effect presets, the expanded design library and account-owned appearance themes.

The existing designer stores its settings in the profile `appearance` JSON snapshot. The Expanded Profile Design Library adds six avatar frames, five entrance animations, nine visual treatments, six effect presets and six additional template compositions (24 palette variants). The changes use the existing designer, renderer and validation paths; the release record identifies the exact CI, production migration and deployment evidence.

## Studio entry point

The Advanced Profile Designer is part of Studio → Customize → Design. It uses the shared `ProfileCard` renderer, so supported changes are shown in the Studio preview and on the published profile. Existing image/video uploads, audio, custom cursor assets, profile sections, blocks, widgets, analytics and publication controls remain separate.

All settings are stored in the existing profile `appearance` JSON snapshot. The normal revision-checked profile save and publication flow continues to manage drafts, publishes and history. Old profiles without the new keys use the existing appearance defaults.

## Avatar frames

The avatar frame wraps the existing avatar image (or fallback initial) without editing the uploaded media. Options include minimal, double ring, neon, gradient, orbit, chrome, glass, pulse, holographic, royal, cyber, eclipse, laurel, prism ring, signal, starlight, shard and halo. The six new frames are Laurel and Prism Ring (Plus), Signal and Starlight (Pro), and Shard and Halo (Studio). Owners can tune ring colours, width, glow and motion.

The frame uses the same identity renderer in Studio and on public pages. Reduced-motion preferences disable decorative frame movement.

## Background adjustments

The editor adjusts the existing selected image or silent video; it does not upload a second background asset. Available controls are zoom, horizontal/vertical position, brightness, contrast, saturation, overlay colour/opacity, blur and fit. The image layer is separate from profile content, so avatar, text, social icons and link buttons are not filtered.

The selected background image/video remains a private media reference in the existing appearance model. It is deliberately excluded from saved theme objects and copy/paste appearance codes. This prevents one profile's private media identifier from being applied to another profile.

## Custom link design

Link designs are associated with the full link destination URL, not the current list position. Reordering links therefore does not move a design to a different destination. The same style is available to recognised social-icon links and text buttons.

Supported controls include solid, outline, minimal, glass, gradient and neon presentation; square, soft and pill shapes; background/text/border colours; border thickness; shadow; and hover motion. The existing destination, URL validation, safe-link policy, external-link attributes, analytics markers and drag ordering remain unchanged.

When a link is removed, its old design reference is harmless because it is not rendered unless a link with that destination exists. Profile saves can prune orphaned references as a future maintenance improvement.

## Entrance animation builder

Animations target the avatar, username, biography, social icons, text links, sections, blocks and widgets. Effects include fade, rise, slide, zoom, blur, flip, bounce, glitch, float, wipe, pop, unfold and snap. Float and Wipe are Plus; Pop and Unfold are Pro; Snap is Studio. The Design Library can apply one of the five new arrivals to all eight supported element groups, after which each group remains independently editable in the Motion tab. The editor controls duration, initial delay, stagger and easing. The animations run once when the profile loads; they do not replace scroll reveal.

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

The Advanced Effects catalogue includes four new backgrounds (Topographic, Film Grain, Silk Flow and Light Leak), three new particle treatments (Falling Leaves, Ribbons and Glow Motes), and two new borders (Etched and Beacon). Six complete presets are available: Field Notes and Soft Focus (Plus), Wildflower, Tidal Glass and Silver Screen (Pro), and Night Orbit (Studio). Each preset is a predefined combination of existing/new layers, remains editable after application, and still passes the normal per-layer and active-layer-count checks. Existing Advanced Effects tier rules continue to be enforced by the effect catalogue and database guard.

## Database and privacy

Migration `20261129040027_profile_designer.sql` adds a version-two appearance validator that delegates unchanged legacy fields to the existing `snoozer.valid_profile_appearance` function, then validates the four new appearance keys. It replaces the draft and publication appearance constraints with the version-two validator.

Saved themes are stored in `snoozer.profile_themes`. Row-level security is enabled and direct table access is revoked. Authenticated security-definer RPCs resolve the verified user on the server, apply the account's current entitlement and restrict list/update/delete operations to that owner. Saved themes exclude background image/video and cursor identifiers.

No user-supplied CSS, HTML, JavaScript or executable animation payloads are accepted. New settings are bounded JSON tokens and enums. Do not place private media URLs, arbitrary content or subscription details in a theme name.

## Verification

Automated coverage present in the repository:

- `tests/profile-designer.test.ts`: subscription-tier rules, expanded frame/animation access and saved-theme slot limits.
- `tests/appearance-transfer.test.ts`: v2 export, v1 compatibility, private media exclusion and invalid codes.
- `tests/profile-effects.test.ts`: bounded effect catalogues, new presets, plan mappings and layer-count limits.
- `tests/design.test.ts`: all 144 template variants and 36 distinct compositions.
- `tests/database.test.ts`: SQL validation, new allowlists, tier guards, saved-theme limits and owner isolation using the repository's PGlite migration suite.

For a change to this feature, run the current pull-request CI and inspect the actual job outcomes. The production migration registry and deployment SHA are recorded in PROGRESS.md. Do not rerun or edit an already-applied migration; use a new additive migration for schema changes.
