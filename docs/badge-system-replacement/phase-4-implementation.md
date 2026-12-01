# Badge system replacement — Phase 4 implementation

**Date:** 1 December 2026  
**Status:** Implemented on the dedicated feature branch  
**Branch:** `feature/badge-system-replacement`  
**Scope:** Creator-facing achievement collection, progress catalogue and aggregate holder percentages.

## 1. Studio collection

The retired `/studio/badges` redirect is replaced with the new creator-facing Achievements page. It loads the verified account's collection through `public.get_my_achievements(p_profile)` and passes the active profile ID, so account awards and profile achievements remain correctly separated.

The page presents the full enabled catalogue with status filters, category selection and text search. Cards show the Snoozer-written requirement, category, rarity, account/profile scope, current progress and award date when earned. The page includes clear empty, no-profile and staged-migration states.

The Grow navigation now includes Achievements, and the selected Studio profile is retained in the route query string.

## 2. Artwork and catalogue presentation

Studio cards reuse the same 60-key original SVG glyph registry used by public profiles. Category colours and rarity treatments remain consistent. The desktop catalogue uses two columns and collapses to one column on narrower screens. Progress bars use accessible `progressbar` semantics and the current numeric target.

## 3. Holder percentages

A new staged migration, `20261201130000_achievement_holder_stats.sql`, adds `public.get_public_achievement_holder_stats()`. It returns only enabled achievement slugs, distinct active holder counts, the verified-account denominator and the rounded percentage. It returns no account IDs, profile IDs, usernames, identity details or award reasons. A single account holding the same profile achievement on multiple profiles counts once for that achievement.

The public aggregate RPC is executable by anonymous and authenticated roles. The underlying achievement catalogue and award tables remain private, and service-role execution of this public statistics RPC is revoked. If the staged holder-statistics migration is not available, Studio still renders the personal collection and marks the holder statistic as temporarily unavailable.

## 4. Purchase and award boundaries

- Team/manual and event achievements are read-only in Studio. A creator cannot self-award or self-claim them.
- Cosmetic entries remain visible as future catalogue items while `shop_enabled = false`; no checkout, purchase or payment control is present.
- No badge visibility mutation or public award setting was added in this phase.
- The new page does not alter the achievement rules, award ledger or legacy archive.

## 5. Verification and release boundaries

Tests cover the verified collection RPC shape, reuse of the shared SVG artwork, aggregate-only holder statistics, Studio route/navigation, no client-side claim or purchase path, and responsive accessible progress presentation. The embedded PostgreSQL migration suite includes a holder-statistics test for distinct account counting, verified-account denominator and role restrictions.

**Execution status:** tests and build were not run in this work session. GitHub workflow/status checks will be verified separately after the branch commit.

All changes are branch-only. No merge, production Supabase migration application, production data write, Render deployment or pull request was performed.
