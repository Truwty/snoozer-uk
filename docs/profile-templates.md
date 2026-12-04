# Snoozer profile template library

**Reviewed:** 4 December 2026

The first-party template library contains 144 free designs built from 36 distinct visual compositions and four colour treatments (Nocturne, Glacier, Parchment and Afterglow), each independently filterable in the gallery. The 144-entry catalogue is generated from source data; it is not a user-submitted template marketplace.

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
- New additions: Monolith (Minimal), Signal Path (Cyber), Contour (Nature), Prism Cut (Creative), Solstice (Cinematic) and Atelier Grid (Creative)

Each composition has its own validated `templateStyle` token and responsive CSS treatment. Colour treatments set background, typography, accent, icon and decorative colours independently of profile content.

## Applying a design

A selected template changes theme and appearance only. A user-uploaded gallery background and existing motion effects are preserved. Links, widgets, gallery items, text sections, blocks, SEO settings and publication state are not replaced. The legacy badge renderer has been retired and the replacement achievement programme is now present in main and the production migration history. See account-security-and-rewards.md for the current achievement and cosmetic-shop status. Sample text sections are offered separately and are only inserted when the profile has no existing sections.

The public profile card, Studio preview and template gallery all use the same ProfileCard renderer. Older profiles without a `templateStyle` value retain the classic presentation.

## Adding a composition

Add a style identifier to `profileTemplateStyles` in `src/lib/profile.ts`, then add one composition record to `src/lib/studio-templates.ts`. Every composition is expanded into all four palettes automatically. The catalogue tests enforce 144 entries, 36 styles and ten categories.

Run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build` before release.

## Database validation

The selected `appearance.templateStyle` is stored with the profile revision. PostgreSQL accepts only the 30 registered first-party style identifiers; arbitrary style names, CSS strings and objects are rejected. The same validator protects draft writes and published revisions, so a chosen design survives saving, publishing and restoring.


## Badge system status

The previous user-created badge presentation and controls are retired. The replacement achievement programme is in main and its migrations are recorded in production. Public profiles use the replacement achievement marks. Legacy records remain private for migration/audit compatibility. The cosmetic catalogue is separate; the Studio shop currently reports no cosmetics listed, so do not describe cosmetic purchases as available.
