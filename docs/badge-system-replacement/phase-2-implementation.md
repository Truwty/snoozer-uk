# Badge system replacement — Phase 2 implementation

**Date:** 1 December 2026  
**Status:** Phase 2 implementation committed to the dedicated feature branch  
**Branch:** `feature/badge-system-replacement`  
**Migration:** `20261201110000_achievement_engine_and_catalogue.sql`  
**Scope:** Private achievement catalogue, measured progress, permanent awards, deduplicated activity and event records, Owner award controls, and regression coverage.

## 1. Product rules carried forward

- The legacy custom/user-created badge system remains removed.
- The replacement catalogue separates measured achievements, Owner/manual recognition, event awards and cosmetic shop candidates.
- Cosmetic candidates are not purchasable in this phase. Every seeded cosmetic has `shop_enabled = false`; no checkout, price, payment or entitlement flow is introduced.
- Owner, Staff, appreciation, Verified, Founder, contribution, community/event and measured-performance awards are not shop items.
- Legacy official awards are copied into a private archive and remain pending explicit mapping. No legacy row is automatically turned into a replacement achievement.
- New award rows preserve their original award time and record their source. Owner revocation stores the actor, time and reason rather than deleting the award.

## 2. Database model

| Table | Responsibility |
|---|---|
| `snoozer.achievement_catalog` | Seeded badge definitions, criteria, scope, rarity and shop eligibility |
| `snoozer.achievement_progress` | Current account/profile progress and evaluation state |
| `snoozer.achievement_awards` | Permanent replacement award ledger, including revocation history |
| `snoozer.achievement_events` | Append-only, idempotent achievement event journal |
| `snoozer.achievement_activity_days` | One UTC activity row per account/day; no visitor identity |
| `snoozer.achievement_profile_stats` | Durable profile view/click counters independent of analytics retention |
| `snoozer.achievement_profile_days` | Daily profile counters for rolling seven/30-day view criteria |
| `snoozer.achievement_legacy_awards` | Verbatim private copy of historical official award rows |
| `snoozer.achievement_legacy_mappings` | Pending/mapped/excluded decisions for every legacy catalogue slug |

All tables have RLS enabled. Direct browser-role table access is revoked; clients use narrow RPCs. The automatic engine and trigger functions are private and have execution revoked from API roles.

## 3. Snoozer-specific automatic criteria

### Profile creation and quality
- **First Impression:** publish a profile.
- **Portfolio Complete:** publish a profile with an avatar, a bio of at least 40 characters, three visible links and one approved gallery item.
- **The Plug / The Big Plug:** three / ten visible links.
- **Gallery Curator:** five approved gallery items.

### Reach and traffic
- **First Wave:** 250 eligible views.
- **Momentum:** 2,500 eligible views.
- **Crowd Favourite:** 25,000 eligible views.
- **Profile Spotlight:** 250,000 eligible views.
- **Million Club:** 1,000,000 eligible views.
- **Click Through / Click Momentum / Click Magnet / Traffic Driver / Click Legend:** 100 / 1,000 / 5,000 / 25,000 / 100,000 eligible link clicks.
- **Viral Week:** 10,000 views in a rolling seven-day window.
- **Trendsetter I / II / III:** 2,000 / 10,000 / 50,000 views in a rolling 30-day window.

### Activity and account age
- Seven / fourteen / thirty / ninety / 180 / 365 consecutive active UTC days.
- Account age of thirty / 180 / 365 / 730 days.
- **Night Owl:** activity recorded in the 00:00–04:59 UTC window on five different days.

### Connections, growth and plan
- **Linked Up:** two supported external identity types.
- **Social Butterfly:** Google, Discord and Yapper identities.
- **Word Gets Around / Community Builder / Network Effect:** three / ten / 25 verified, non-withdrawn referral attributions.
- **Premium Member:** an active Plus, Pro or Studio plan.
- **Collector:** fifteen non-cosmetic replacement achievements.

The new catalog also seeds the Owner/manual, contribution, community/event and cosmetic entries for the later Studio, Owner and shop phases. Their source/eligibility is explicit in the catalogue; event and manual entries are not client-claimable.

## 4. Measurement and retention boundaries

- Lifetime views are bootstrapped from Snoozer's existing lifetime view leaderboard and retained daily view aggregates. Future verified analytics deltas continue to increase the replacement counter.
- The previous analytics system retains daily clicks according to plan retention. That data cannot prove a complete all-time click total. The new lifetime click counter therefore starts at zero on release and counts verified clicks from this migration forward; it does not present a partial historical window as lifetime activity.
- Rolling view history is seeded from the last 60 UTC days. New daily aggregates are retained for the rolling achievement windows without storing browser hashes, visitor identifiers, URLs or raw visitor events.
- Activity streaks start with the first recorded activity day after this migration. No historic login streak is inferred.
- UTC is used consistently for activity days, night-owl windows and rolling windows.

## 5. Event and award security

- The activity RPC obtains the verified account from the current Supabase Auth session; the client cannot submit an arbitrary owner ID.
- Existing analytics receipts and ownership checks remain upstream of the profile counter trigger. Only the resulting deduplicated aggregate deltas reach the achievement counters.
- The service-role event ingestion RPC accepts a fixed event-type allow-list, verified account/profile ownership, bounded details and quantity, a bounded event timestamp, and a unique idempotency key.
- Owner/manual and event award actions call `snoozer.admin_actor(true)`, which requires a platform Owner and AAL2. Each award/revocation writes to `snoozer.admin_audit_events` with a reason.
- Public reads return only enabled, non-revoked, public awards on published, unblocked profiles. Account awards appear alongside profile-specific awards.
- Cosmetic shop candidates are catalogued but not purchasable. The event ingestion function does not itself grant an achievement; manual/event awards still require the controlled award path.

## 6. Application integration

Successful email, Google/Discord OAuth and Yapper sign-ins record one account activity day once MFA is satisfied. Successful authenticator and single-use recovery-code sign-ins also record activity; telemetry failures are deliberately non-blocking and cannot prevent sign-in.

The engine exposes:
- `public.record_my_achievement_activity()` for the authenticated activity day.
- `public.get_my_achievements(profile_id)` for account/profile progress and awards.
- `public.get_public_profile_achievements(username)` for the public award projection.
- `public.owner_award_achievement(...)` and `public.owner_revoke_achievement(...)` for AAL2-gated Owner administration.
- `public.record_achievement_event(...)` for the service-role-only trusted event journal.

The old profile badge renderer remains retired during this database phase. The new public projection is available for the later public profile renderer; Studio/Owner catalogue screens, bespoke SVG artwork, badge notifications and shop UX are not part of Phase 2.

## 7. Verification and release boundaries

The PGlite migration suite has been extended to cover:
- migration of legacy award history without automatic replacement awards;
- daily activity idempotency and consecutive UTC streaks;
- profile view/click and rolling-window milestone award creation;
- Owner AAL2 enforcement, event-source attribution and audit records;
- service-role-only, idempotent event ingestion;
- denial of direct client access to private award tables.

**Execution status:** the source tests have been added but have not been run in this work session. GitHub branch status/workflow checks must be verified separately before merge.

This work is branch-only. It does not merge to `main`, apply any Supabase migration to production, change production Supabase data, open a pull request, or trigger a Render deployment.
