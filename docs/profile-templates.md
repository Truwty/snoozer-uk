# Snoozer profile template library

**Reviewed:** 27 November 2026

The first-party template library contains 120 free designs built from 30 distinct visual compositions and four colour treatments (Nocturne, Glacier, Parchment and Afterglow), each independently filterable in the gallery. The 120-entry catalogue is generated from source data; it is not a user-submitted template marketplace.

## Categories

- Minimal: Slate, Monograph, Paper Margin
- Anime & illustration: Sakura Dream, Oni Bloom, Cel Shaded
- Cinematic: Noir Frame, Last Light, 35mm Grain
- Cyber & tech: Terminal, Green Matrix, Synthwave 84
- Nature: Moss & Fern, Deep Current, Desert Bloom
- Gaming: Arcade Cabinet, Esports Arena, Pixel Quest
- Creative: Creative Studio, Brutalist Grid, White Cube
- Music: Vinyl Room, Waveform, Backstage Pass
- Pastel: Cloud Nine, Soft Bloom, Lilac Haze
- Luxury: Obsidian Club, Goldline, Velvet Room

Each composition has its own validated `templateStyle` token and responsive CSS treatment. Colour treatments set background, typography, accent, icon and decorative colours independently of profile content.

## Applying a design

A selected template changes theme and appearance only. A user-uploaded gallery background and existing motion effects are preserved. Links, widgets, gallery items, text sections, blocks, SEO settings and publication state are not replaced. Official Snoozer awards and custom profile badges are displayed beside the profile name. The Studio badge manager controls which badges are public and their display order; custom badges remain visually distinct from verified awards. Sample text sections are offered separately and are only inserted when the profile has no existing sections.

The public profile card, Studio preview and template gallery all use the same ProfileCard renderer. Older profiles without a `templateStyle` value retain the classic presentation.

## Adding a composition

Add a style identifier to `profileTemplateStyles` in `src/lib/profile.ts`, then add one composition record to `src/lib/studio-templates.ts`. Every composition is expanded into all four palettes automatically. The catalogue tests enforce 120 entries, 30 styles and ten categories.

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` before release.

## Database validation

The selected `appearance.templateStyle` is stored with the profile revision. PostgreSQL accepts only the 30 registered first-party style identifiers; arbitrary style names, CSS strings and objects are rejected. The same validator protects draft writes and published revisions, so a chosen design survives saving, publishing and restoring.


## Profile badge presentation

Public profiles render the owner's selected official and custom badges in a compact identity capsule beside the display name. Badge order follows the owner's saved display order. Each badge exposes its name through a keyboard-focusable tooltip and accessible label. Custom badge artwork is served through the controlled `/media/badges/[id]` route; official awards use the first-party Snoozer badge sprite.
