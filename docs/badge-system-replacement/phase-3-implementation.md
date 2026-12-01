# Badge system replacement — Phase 3 implementation

**Date:** 1 December 2026  
**Status:** Implemented on the dedicated feature branch  
**Branch:** `feature/badge-system-replacement`  
**Scope:** Original catalogue icon artwork and public-profile achievement rendering.

## 1. Visual reference

The supplied screen recording shows a dark two-column badge catalogue with compact square icon tiles, distinct coloured pictograms and concise names/descriptions. The replacement public-profile marks use individually authored vector paths and colour treatments based on the eight catalogue categories. No emoji, text initials, external icon service or legacy badge sprite is used.

## 2. Original icon artwork

The public-profile badge component maps every `icon_key` seeded by the Phase 2 catalogue to an original inline SVG path. A source-level test extracts the seeded keys from the Phase 2 migration and checks exact coverage of the icon registry. Unknown keys render no mark rather than falling back to an unrelated symbol or text.

## 3. Public profile integration

The public profile route requests `public.get_public_profile_achievements(p_username)` in parallel with its existing Discord presence request. Its response is validated separately from the published profile document; the existing profile Zod schema and publication data contract are unchanged.

Only the RPC's eligible public projection is rendered. This includes public, non-revoked awards for the profile and account-level awards projected to that published profile. The public profile keeps the first nine marks visible and provides an accessible `+N` disclosure for the remainder. Tooltips and accessible labels include each achievement's name and description. Rarity and category drive restrained colour treatment.

If the Phase 2 database migration is not yet available in the target database, the read helper logs the projection error and returns an empty list. The public profile itself continues to render.

## 4. Boundaries

- No database migration was added, changed or applied in Phase 3.
- No legacy badge data or renderer was reintroduced.
- No Studio catalogue, Owner management page, badge purchase flow, notifications or payment entitlement was added.
- The profile only reads the controlled public RPC; there is no client-side badge-claim path.
- Changes are branch-only. No merge, production Supabase write, Render deployment or pull request was performed.

## 5. Verification

A new Vitest contract test checks the seeded icon-key coverage, RPC field mapping and public-only filter, route integration, legacy-renderer exclusion, and responsive presentation selectors.

**Execution status:** tests have been added but could not be run in this work session because the container could not resolve GitHub to retrieve a local working copy. GitHub CI status/workflow checks must be verified separately after the branch commit.
