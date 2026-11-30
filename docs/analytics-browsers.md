# Historical browser observations

**Reviewed:** 30 November 2026. Browser-level reporting has been retired from new profile analytics events.

Snoozer now records automatic aggregate page views and link clicks without a persistent browser identifier. The current client no longer creates per-profile/day browser codes or sends browser identifiers to the analytics API. It does not use analytics cookies or browser storage for ordinary views/clicks.

The legacy `profile_browser_days` table, owner reader and CSV contract remain for historical compatibility. Existing observations were approximate browser counts, not unique people. They are not backfilled, extended or used by the current public leaderboard. Historical rows are removed through the existing bounded analytics cleanup and plan-retention lifecycle; profile deletion still cascades to their data.

No new visitor IDs, fingerprinting, cross-day identity or cross-profile tracking is introduced. The daily view/click event UUID remains a random one-event receipt used only to deduplicate delivery on the same UTC day.

The existing service-only cleanup continues to remove old browser hashes, receipts and expired aggregate days. The table remains private with RLS and direct table access revoked. Do not describe the legacy browser totals as current live unique visitors or use them to infer unique people.
