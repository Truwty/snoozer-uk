# Profile analytics and views leaderboard

**Reviewed:** 2 December 2026  
**Entry point:** Studio → Analytics for the selected profile.

This guide combines the first-party event contract, public views leaderboard, traffic/campaign breakdowns, historical browser-data limits and export API. Counts are event totals, not unique people.

## Collection and privacy

Published profiles automatically send a view event when rendered. Marked profile links send click events. The first-party profile analytics pipeline is separate from optional third-party measurement. It does not set analytics cookies, read or write analytics local storage, or create persistent browser/visitor identifiers. Google Tag Manager is a separate optional integration and only loads after an explicit analytics opt-in; see [google-tag-manager.md](google-tag-manager.md).

The event pipeline:
- accepts only the exact configured site Origin, application/json and a bounded payload;
- validates username, event UUID, event kind and (for clicks) one-based position plus the exact published URL;
- reduces the referrer to one fixed source category: direct, search, social, video, developer, email or other;
- reduces the request user-agent to mobile, tablet, desktop or unknown;
- accepts a campaign only as a valid UUID belonging to the profile and active campaign;
- excludes known crawlers, server-validated owner views, invalid origins, Do Not Track and Global Privacy Control requests;
- supports approximate country totals only as a separate explicit opt-in.

Raw referrer URLs, full user-agent strings, arbitrary UTM text, raw IP addresses and cross-profile visitor identifiers are not stored in the profile analytics tables. Provider request logs can have separate retention; this does not make a claim about every infrastructure log.

Reloads can add another view. A view is counted for each rendered page instance, not for each human. Browser checks and origin headers do not prove that an HTTP request came from a human; non-browser clients can spoof some headers.

## Published-link integrity

A click must match the currently active immutable publication's link position and exact URL. Draft links, stale links from an older publication and forged destinations do not count. A late click from a page that has since been republished may be discarded.

Links navigate directly. Analytics failure does not block navigation. The client does not retry a failed event. This is not an opaque redirect or financial attribution system.

## Storage, replay protection and retention

Analytics aggregates store profile ID, UTC day, integer view/click totals, fixed source/device groups and an active campaign UUID where supplied. Random event UUID receipts provide same-day duplicate-delivery protection; they are not stable visitor identifiers.

The database serialises increments and deduplicates by profile/day/event UUID/event kind. Receipts expire after the UTC day boundary. Fresh fabricated IDs can still inflate counts; per-profile daily caps are storage guardrails, not complete abuse prevention or request rate-limiting.

Retention follows the plan catalogue:

| Plan | Daily analytics retention |
| --- | ---: |
| Free | 30 days |
| Plus | 180 days |
| Pro | 730 days |
| Studio | 1,095 days |

Expired history is removed when a profile receives events and by the bounded maintenance worker. The production Supabase job snoozer-analytics-cleanup-v1 was verified active on a five-minute schedule on 2 December 2026. The command npm run cleanup:analytics remains available for authorised manual catch-up. Downgrades expire history outside the new retention window; purged aggregates cannot be reconstructed.

Approximate country reports are separately opt-in and store a two-letter country code. Do not describe them as precise location or use them to identify an individual.

## Campaigns and traffic reporting

Creators can create campaigns in Studio → Analytics → Campaigns. A share URL may contain a generated campaign UUID in utm_campaign. The client does not send arbitrary campaign names, UTM content/medium/term values or raw query strings. The database attributes only an active campaign belonging to that profile. Other campaign values are grouped as No campaign.

Traffic and device groups are approximate category totals. They are not identity, attribution or advertising profiles.

## Dashboard and CSV export

Daily charts and the accompanying semantic table show the same validated totals. The table retains exact UTC dates and counts. The authenticated CSV endpoint is GET /api/v1/analytics/export and supports:
- days (default);
- links;
- traffic;
- browsers (historical rows only).

The export requires a confirmed owner session and the requested profile must belong to that account. It is private/no-store, attachment-disposition and nosniff. Creator labels and URLs are CSV-quoted and spreadsheet formula prefixes are neutralised. Invalid query returns 400, missing/unconfirmed authentication returns 401, non-owned profile returns 404 and service/schema errors return 503.

The POST /api/v1/analytics/view endpoint accepts a strict view/click event. It returns 204 for acknowledged intake, including events intentionally filtered by privacy, bot, owner, publication, cap or duplicate rules. 204 does not mean a unique human was identified.

## Historical browser observations

New analytics events no longer create browser IDs or browser-level visitor observations. The legacy table and owner export projection remain for historical compatibility and bounded expiry. Old browser counts are approximate observations, not unique people. They are not extended, backfilled or used as a current public leaderboard identity metric.

## Views leaderboard

The public /leaderboard route exposes All Time Views and Monthly Top Views. It ranks up to 50 published, activated and unrestricted profiles, including profiles with zero eligible views. It is separate from Discover listing and search-engine indexing.

- All-time totals are held in the dedicated leaderboard aggregate and do not expire with plan-specific daily analytics retention.
- Monthly totals use UTC calendar months; each new month starts at zero.
- Eligible page views update the leaderboard; link clicks do not.
- Profiles that are unpublished or restricted are hidden from public results without deleting their counters.
- A private Owner-level exclusion list can suppress designated QA accounts without deleting profiles or analytics.
- Deleted profiles cascade to their leaderboard counts.
- The public reader uses a bounded RPC; raw analytics tables remain private.

A view is still an event, and reloads may count again. Leaderboard numbers are not unique visitors or an independent measure of a person's reach.

## Operational verification

Tests cover event schema, origin/privacy-signal filters, publication URL matching, replay protection, owner exclusion, caps, retention, CSV safety and profile deletion. Use the current CI run and deployment SHA in [PROGRESS.md](PROGRESS.md); old run numbers in feature notes are historical evidence only.

Do not add persistent visitor IDs, browser fingerprinting, arbitrary tracking query strings or new analytics cookies without a reviewed privacy/security design.


## Deeper Creator Analytics 2.0

The Studio Analytics dashboard uses the bounded snapshot reader `public.get_my_profile_analytics_snapshot(uuid,date,date,date,date)`, added by production migration `20261204150726_analytics_v2_period_snapshot`. It returns the selected reporting window, period totals, daily activity, historical link destinations, coarse source/device groups, campaign buckets and eligible country totals in one response. The function is executable by authenticated users only and calls `snoozer.verified_user()` before checking that the selected profile belongs to that account. Its `SECURITY DEFINER` body uses an empty search path and fully qualified table/function names.

### Reporting periods and comparisons

Studio supports 3, 7, 30, 90, 180 and 365-day periods, plus all available history. The reader clamps every requested period to the current plan's analytics retention and never returns dates beyond the current UTC day. The reporting boundary also starts no earlier than the current publication's activation date. All available history starts at the earliest aggregate day still retained for the selected profile; if there are no aggregate rows, it starts on the later of the activation date and the current UTC day.

A fixed period is compared with the immediately preceding, equal-length UTC calendar window only when that full previous window is still inside both the plan retention boundary and the profile's activation history. Otherwise, comparison values are unavailable, not zero. A previous-period count of zero is shown as new activity rather than an invented percentage. Missing days within a valid period are rendered as zero in the chart and remain part of the calendar-day average.

The dashboard's **Clicks per 100 views** is calculated as recorded click events divided by recorded view events, multiplied by 100. It is not a unique-person conversion rate and can exceed 100 when several links are clicked during the same or different page visits. Snoozer does not record per-link impressions, so per-link click totals and the share of clicks among the listed destinations must not be described as a click-through rate.

### Link, campaign and traffic reports

- Link reporting aggregates click records by the published destination label and URL, retaining historical destinations across publication changes. The response is bounded to the top 100 destination rows for the selected period.
- Campaign reporting aggregates the existing generated campaign identifiers, and includes a separate **No campaign** bucket. Campaign names remain creator-managed Studio data; visitor events can only select a valid active campaign belonging to the published profile.
- Traffic reporting groups existing source and device categories. It does not return raw referrer URLs, user-agent strings, arbitrary UTM parameters or visitor identifiers.
- Country reporting remains separately opt-in and keeps the existing minimum of three views per country. Country totals are approximate and are not precise visitor locations.
- The insight summaries are deterministic, based on aggregate data and minimum sample thresholds. They are not generated by a third-party AI service and do not infer a person's identity or intent.

### CSV reports

The authenticated export endpoint supports `summary`, `days`, `links`, `campaigns` and `traffic` reports for the selected period. The legacy `browsers` export remains available only for historical compatibility. Exports are private/no-store attachments, use server-side profile ownership checks, quote CSV values and neutralise spreadsheet formula prefixes. When no valid comparison window exists, previous-period cells are blank rather than populated with false zeroes.

### Query and privacy boundaries

Analytics 2.0 reads the existing `profile_view_days`, `profile_link_days`, `profile_traffic_days`, `profile_country_days` and `analytics_campaigns` aggregates. It adds no collection endpoint, tracking cookie, persistent browser ID, fingerprint, raw IP storage or per-person visitor profile. The snapshot reader is intentionally a single bounded query path; the underlying private analytics tables remain inaccessible directly to ordinary client roles.

Automated coverage includes UTC period construction, comparison states, zero-day filling, safe event-ratio calculations, evidence thresholds and CSV formula protection. Database migration, RLS/function grants, browser behaviour and production acceptance are recorded in `PROGRESS.md`.
