# Profile analytics

**Reviewed:** 30 November 2026. Accessible from the selected profile's Studio through Analytics. This guide describes the implemented event, retention, reporting and export contracts; see [analytics API](analytics-api.md), [browser methodology](analytics-browsers.md) and [campaigns](analytics-campaigns.md) for focused details.

## Collection and privacy

Published profile pages automatically send a view event when rendered and click events for marked profile links. There is no analytics consent banner or opt-in for these core counters. Collection uses first-party requests and does not set analytics cookies, read or write analytics local storage, or create persistent browser/visitor identifiers. Do Not Track and Global Privacy Control signals, known crawlers, profile-owner activity and invalid origins are still excluded. Reloads can count as additional views; these are event totals, not unique people.

The application stores profile ID, UTC day, integer view/click totals and random per-event UUID receipts for same-day replay prevention. A receipt is not reused across page loads and does not identify a visitor. The current event writer does not store referrer, campaign, device or browser dimensions, IP addresses, full user-agent strings or cross-profile visitor identifiers in the profile analytics tables. Per-link reporting stores the creator's published label, destination, revision and position; visitor-supplied URLs must exactly match that publication. Approximate country reporting is separate and requires an explicit opt-in. Request logs at Render/Supabase have separate provider retention; this is not a claim about all infrastructure logs. The account ID used to exclude signed-in owners comes from server-validated Supabase Auth, is passed only through the trusted service RPC, and is not retained in analytics.

`POST /api/v1/analytics/view` accepts a strict JSON event (`kind: view | click`, username and random event UUID; click also includes one-based position and published URL). The server checks the exact configured origin, body/content-type limits, known crawler user agents, privacy headers and schema. Cross-origin calls cannot write via a browser. Origin and user agent checks do not prove a human visitor; raw HTTP clients can spoof them.

Only published profiles count. A click must match the current immutable publication's position and URL; draft links, stale publication links and forged destinations do not count. A changed publication may therefore drop a late click from an older open page. Links always navigate directly, even when the analytics service fails. This increment does not yet introduce opaque link redirects.

Views count once per rendered page instance. Reloads may count again. Clicks count primary and middle-button activations, not keyboard context-menu navigation. The client does not retry failed sends or block navigation. Counts are approximate event totals, never unique people or financial attribution. Browser-level unique counts are no longer collected; historic browser observations are described in [the archived browser methodology](analytics-browsers.md).

## Storage boundaries and retention

Migration 20261110005500 enables RLS and revokes direct access from all application roles. Only service_role can call the write/maintenance RPCs; only verified owners can call the selected-profile read RPC. Deleting a profile cascades its aggregates and replay receipts.

Row locking serializes increments; (profile, UTC day, UUID, event kind) deduplicates daily delivery. Receipt UUIDs are independent random events, not browser or visitor IDs. Receipts are removed on the next UTC day during intake or maintenance. Replay prevention is scoped to the current day; a fabricated/replayed request with fresh IDs can inflate counts. A hard cap of 10,000 views and 10,000 clicks per profile per UTC day limits retained receipts. This is a storage guardrail, not complete anti-abuse protection or request-rate limiting.

Plan catalogue retention controls visible and retained daily totals: Free 30, Plus 180, Pro 730, Studio 1,095 UTC days. Intake purges expired data for that profile. `npm run cleanup:analytics` invokes service-only bounded maintenance for inactive profiles (up to 5,000 old receipts and 100 expired daily rows per invocation); repeat to drain backlog. Use ignored local environment or secure runner settings, never CLI key arguments or committed secrets. A native staging pg_cron runner is configured and its scheduled execution verified; see analytics-browsers.md. Read retention remains enforced if maintenance is delayed. Downgrades expire analytics outside the new window; unlike media this aggregate history is not recoverable after purge.

## Dashboard and export

Daily bar charts and a semantic data table show the same validated totals. Silver and green have accompanying text labels; exact values and UTC dates remain available in the table. Days without activity are omitted, explicitly labelled. The authenticated CSV contains only dates and integers, has no-store caching, attachment disposition and nosniff. An unauthenticated request returns 401; a different owner's profile returns no data (404 export, empty owner RPC result).

## Verification and operational notes

Automated verification covers the event schema, origin and privacy-signal filters, published-link matching, same-day event replay protection, owner exclusion, profile retention, daily caps, CSV safety and deletion. The disposable Supabase browser journey verifies that a public profile view is recorded without a consent flag or analytics browser storage, that marked link clicks increment their daily totals, and that owner exports remain restricted to the profile owner.

The current migration and matching application changes must be applied together. Historical campaign, device and browser-report tables remain available for existing records, but the new event writer does not add new rows to those dimensions. Approximate country totals remain separately opt-in.