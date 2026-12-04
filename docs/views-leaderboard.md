# Views Leaderboard

**Reviewed:** 2 December 2026. The public route exposes All Time Views and Monthly Top Views using automatically recorded eligible profile-view events. Counts are events, not unique visitors.

The public `/leaderboard` route ranks up to 50 published, activated and unrestricted profiles, including profiles with zero recorded views. It is not gated by Discover directory opt-in or Premium status. There is no leaderboard opt-in or Studio visibility switch. Discover directory listing and search-engine indexing remain independent preferences. A private owner-level exclusion list suppresses designated QA accounts across every profile they own.

## What is counted?

The leaderboard is built from automatic first-party `profile_view_days` updates. A published page render may add one view; a reload may add another. Click-only updates do not increase the leaderboard.

- All-time views live in `snoozer.profile_view_leaderboard.total_views` and do **not** expire with plan-specific daily analytics retention.
- Current-month views live in `month_views`, anchored to a UTC calendar month. A subsequent month begins at zero; eligible profiles remain listed with zero monthly views until new eligible activity arrives.
- New views are recorded automatically for published profiles. The server still filters known crawlers, profile-owner activity, invalid origins, replayed event receipts, daily caps and requests carrying Do Not Track or Global Privacy Control signals.
- No analytics cookie, persistent browser ID or cross-profile visitor identifier is used for ordinary profile views and clicks. A random event UUID is used only for same-day duplicate-delivery protection.
- Historical totals begin with data retained when the leaderboard launched. Older daily history already deleted by plan-based retention cannot be reconstructed.
- Every currently published, activated and unrestricted profile appears, even if it has no row in the view-counter table yet. Profiles with no totals are shown with zero views. Unpublishing or a moderation restriction removes a profile from public results without deleting its counters. Private owner-level exclusions hide all profiles for the designated account without deleting any profiles or analytics.
- Deleting a profile cascades to its leaderboard counts.
- Only the validated, capped `public.get_views_leaderboard('all'|'month')` RPC is exposed to anonymous readers. Raw analytics tables remain private.

## Public presentation

- The period switcher keeps the existing `/leaderboard` and `?period=month` URLs and clearly identifies the active period.
- Positions one to three appear in a featured podium. The first-place profile receives stronger emphasis without changing the ranking order.
- Positions four to fifty remain in a compact, keyboard-accessible table with public avatar, display name, handle and recorded view count.
- Empty and temporarily unavailable states are distinct and provide a clear next step. Small viewports stack the podium cards and keep the ranking table within the viewport.

## Deployment order

1. Apply `supabase/migrations/20261130083206_profile_leaderboard_exclusions_and_zero_view_rows.sql` to the intended hosted Supabase project using the normal backed-up migration process; never reset the hosted database.
2. Deploy the matching web commit.
3. Open `/leaderboard` and switch between All Time Views and Monthly Top Views.
4. Confirm every published, activated and unrestricted profile appears with its current count (including zero), regardless of Discover or SEO settings. Confirm excluded QA owners are absent from both periods, and unpublished or restricted profiles stay hidden.
