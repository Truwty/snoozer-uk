# Badge system replacement — Phase 1 audit

**Status:** Phase 1 implementation on `feature/badge-system-replacement`  
**Scope:** Audit the legacy badge system, remove its public presentation and Studio controls, and retire user-created badges. This phase does not add the replacement catalogue or apply production changes.

## Approved product decisions

- Remove the existing user-created/custom badge feature completely.
- Allow a defined subset of purely cosmetic badges to be purchased through a future Snoozer badge shop.
- Build every supporting feature required by the full replacement catalogue.
- Keep Owner, Staff, Verified, Founder, contribution, event-participation and measured-achievement awards unavailable for purchase.
- Do not merge to `main`, apply production Supabase migrations or trigger Render deployments.

## Source recording inventory

The supplied recording presents a dark, two-column catalogue. Cards use a small coloured icon tile, a distinct pictogram, a title, a short requirement and a holder-percentage label. The set covers these concepts:

### Identity and recognition
Owner, Staff, personal appreciation, Verified, OG, OG 2, Rare, Founder, Early, Beta Tester, Partner, Donor, Supporter, Premium, Booster and pre-launch recognition.

### Contributions and creativity
Bug Hunter, Bug Hunter II, Developer, Editor, Designer, Artist, Idea, Better Together, Completionist and Hall of Fame.

### Community and social
Guest List, Linked Accounts, Was There, Social Butterfly, Plug, Big Plug, Romantic, Loved, Adored, Wears the Tag and Survivor.

### Profile reach
100 Views, 1K Views, 10K Views, 100K Views, 1M Views, Viral, Page of the Week, 50 Clicks, 1K Clicks, 500 Clicks, 10K Clicks and 100K Clicks.

### Activity and loyalty
7 Day Streak, 30 Day Streak, 60 Day Streak, 100 Day Streak, 365 Day Streak, One Month, Six Months, One Year and Two Years, plus Night Owl.

### Creator growth and referrals
Trendsetter I, Trendsetter II, Trendsetter III and referral/invitation achievements.

### Gifts, collectibles and shop cosmetics
Gifter, Gifter II, Gifter III, Giver, Rich, Vampire, Ghost, Fairy, Lover, Trader, Mysterious, Angel Number, Lucky Number, Collector, Advent and Season Sweep.

Names and qualifying conditions will be rewritten for Snoozer. The recording is a visual and feature reference, not an eligibility policy. Exact thresholds, event rules, rarity and purchase eligibility will be established in the replacement catalogue.

## Current repository implementation found

The audit was performed against the branch base at commit `c9df473104c41309d93481567f39f08c782715b0`.

### Official awards
- `snoozer.badge_catalog` stores legacy definitions.
- `snoozer.profile_badges` stores awarded rows, timestamps, issuer/reason metadata, visibility and revocation state.
- `snoozer.award_profile_milestones` and associated database triggers issue legacy automatic milestones.
- `public.get_my_profile_badges`, `public.set_my_profile_badge_visibility` and Owner RPCs expose the prior management contracts.
- `snoozer.public_profile_badges` builds the public profile badge payload.
- `public.get_published_profile` currently adds the badge payload to published profile JSON.

### User-created badges
- `snoozer.custom_profile_badges` stores user-created badge data.
- `custom-badges` is a private Storage bucket for uploaded custom artwork.
- Studio server actions create, update, reorder, hide and delete custom badges.
- `/media/badges/[id]` serves approved custom artwork.
- The plan model includes a `custom_badges` quota exposed as `quotas.customBadges`.
- The account data archive includes a `custom_profile_badges` field.

### Application presentation
- `ProfileBadgeList` is rendered beside the profile display name.
- A separate Owner marker is also rendered in the public profile identity row.
- `/studio/badges` contains official collection management and user-created badges.
- Studio navigation exposes Badges.
- Owner navigation exposes Badges, although the Owner route currently redirects to the Owner overview.
- The profile template documentation still describes the old official/custom badge presentation.

## Phase 1 retirement behaviour

1. Stop rendering the old official/custom badge strip and the separate legacy Owner marker on public profiles.
2. Remove the Badges entry from creator and Owner navigation.
3. Redirect the old Studio badge route to the Studio overview while its replacement is under construction.
4. Remove the user-created badge page components, server actions and custom-art route.
5. Remove the old artwork sprite and renderer that only served the retired UI.
6. Remove the custom-badge plan quota from the application entitlement schema and API response. Keep the deprecated physical `plan_versions.custom_badges` column inert for now: `snoozer.effective_plan` exposes the complete `plan_versions` composite row type to other plan/entitlement functions, so safely removing this field requires a separate plan-record type migration.
7. Add a forward-only Supabase migration that:
   - disables the old catalogue so legacy triggers stop issuing new awards;
   - removes the badge payload from published-profile JSON;
   - revokes legacy badge-management RPC permissions;
   - drops custom-badge RPCs, table, private Storage objects and bucket;
   - removes the custom-badge plan quota;
   - removes custom badge data from the account archive response;
   - preserves existing official award rows and catalogue definitions privately for controlled migration into the replacement programme.
8. Update tests and documentation so they describe the retired state accurately.

## Historical data policy

The migration deliberately retains `snoozer.profile_badges` and `snoozer.badge_catalog` as private historical source data. The replacement phase must explicitly map, exclude or expire legacy awards; it must not silently reinterpret every old award as a new achievement. Award timestamps, issuer/reason fields and revocation history must be preserved when a legacy award is carried forward.

The user-created badge feature is explicitly being removed. When the migration is applied, user-created badge records and their private uploaded artwork are deleted with the table and Storage bucket. Production is not affected by this branch-only migration until it is later approved, merged and applied.

## Visual acceptance reference

- Two-column desktop grid; one-column mobile layout.
- Compact cards with a fine low-contrast border and dark surface.
- A consistent square icon tile with a distinct, bespoke pictogram.
- Individual foreground/background colour pairs that remain legible on dark UI.
- No emoji glyphs, initials or generic fallback symbols as final art.
- Every replacement badge receives an individually authored SVG symbol; shared geometry and stroke rules keep the set visually consistent.
- Badge cards show a Snoozer-written description, truthful eligibility, rarity and a holder percentage calculated from live eligible-account counts.
- Purchased cosmetic badges must be clearly separated from trust, staff, Owner, verification, contribution and earned-milestone badges.

## Deferred to later phases

This audit phase does not create the replacement badge catalogue, SVG artwork, badge shop, payment flow, new social/referral/event features, achievement progression engine, notification UI, Studio redesign or Owner badge administration. Those remain in their planned phases.
