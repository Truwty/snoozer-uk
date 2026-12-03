# Owner Control Centre 4.0

**Scope:** The Owner Control Centre 4.0 expansion of the existing Owner 3.0 application.
**Security model:** Existing platform Owner registry and database-enforced AAL2 for privileged mutations remain mandatory.
**Release evidence:** See [PROGRESS.md](PROGRESS.md) for the exact main commit, production migration history, CI and Render deployment record.

## Purpose

Owner Control Centre 4.0 adds dedicated infrastructure, financial, feature-management, automation, dashboard-personalisation and unified-community workspaces to the existing Owner application. It extends the deployed Owner 3.0 foundations; it does not replace the original user, profile, moderation, privacy, security, Discord, Yapper, support, announcements, analytics or status workflows.

All routes remain under `/owner` and the shared server-side `requireOwner()` gate. Existing destinations and their underlying RPCs are preserved.

## Workspaces

| Route | Purpose |
| --- | --- |
| `/owner` | Existing Owner dashboard, expanded 4.0 shortcuts and navigation |
| `/owner/infrastructure` | Application health, optional read-only Render service/deployment metadata, public provider status and PostgreSQL cron inventory |
| `/owner/revenue` | Read-only Stripe subscription/invoice reporting plus Snoozer entitlement and configured-price overview |
| `/owner/revenue/export` | Owner-only CSV summary with aggregated values and no customer-level personal data |
| `/owner/moderation` | Existing reports, cases and appeals with queue totals and search/status filters |
| `/owner/community` | Unified read-only summary of Discord, Yapper and cross-platform support queues |
| `/owner/preferences` | Per-Owner dashboard widget visibility, default analytics range and whitelisted pinned destinations |
| `/owner/features` | Private feature registry and deterministic account rollout controls |
| `/owner/automations` | Scheduled internal Owner reminders, notifications and execution history |

The existing `/owner/discord`, `/owner/yapper`, `/owner/support`, `/owner/announcements`, `/owner/system`, `/owner/status`, `/owner/privacy`, `/owner/security`, `/owner/audit`, `/owner/users` and `/owner/profiles` destinations continue to own their current workflows.

## Authorization and data boundaries

- The shared Owner shell validates the current session and Owner registry membership. A hidden control or client-side check is never an authorization boundary.
- Every new read model verifies the current Owner using `snoozer.admin_actor(false)`.
- Every feature-flag or automation mutation uses `snoozer.admin_actor(true)`, which requires a current verified Owner AAL2 session.
- Private feature, automation, run and notification tables have RLS enabled and direct table grants revoked from public, anon, authenticated and service_role. Reads and writes use narrowly scoped functions.
- Every new mutation records an event in the existing `snoozer.admin_audit_events` history.
- The new migration is forward-only. Never rewrite or replay an already applied migration.
- No new service-role key, Stripe credential, Render credential, Discord bot token, Yapper bot token or Zoho secret is returned to the browser.

## Dashboard preferences

The private `snoozer.owner_dashboard_preferences` table stores each Owner’s hidden widget IDs, default activity range (7/30/90 days) and pinned internal Owner destinations. Reads use an Owner-checked RPC; writes require AAL2 and an audit record. Widget IDs and destination paths are strict database allow-lists. These preferences change only the current Owner’s dashboard presentation, not platform configuration or access.

## Feature registry

The registry is stored in `snoozer.owner_feature_flags`. The Owner UI supports new registry entries and audited enable/disable/rollout changes.

The SQL evaluator `public.snoozer_feature_enabled(p_key)`:
- requires an authenticated account;
- returns false for unknown keys, invalid keys, disabled flags and a zero-percent rollout;
- returns true for an enabled 100-percent rollout;
- assigns partial cohorts deterministically from the authenticated account UUID and feature key;
- never grants a subscription entitlement, changes billing state, bypasses restrictions or grants Owner access.

A newly registered flag is inert until its feature implementation explicitly calls the evaluator through `src/lib/feature-flags.ts`. The initial seeded registry entries are disabled. They do not switch existing product behaviour.

## Automation engine

The first release intentionally supports one low-risk action: create an internal notification for each registered platform Owner.

A rule contains a name, description, daily or weekly cadence, Europe/London local time, notification title and notification body. Rules are created and toggled through Owner AAL2 database RPCs. Every execution is represented by a unique `(rule_id, scheduled_for)` run record. Notifications are unique per run and Owner.

The `snoozer-owner-automation-tick` PostgreSQL cron job calls `snoozer.owner_automation_tick()` each minute. The tick function claims due rules with row locking and `SKIP LOCKED`, creates idempotent run and notification records, and advances the next schedule using Europe/London local time so daylight-saving transitions do not shift the requested wall-clock time.

The system deliberately does not execute:
- arbitrary SQL, JavaScript, shell commands or user-supplied expressions;
- unrestricted HTTP/API requests;
- public Discord/Yapper announcements or mass DMs;
- account bans, suspensions or session revocation;
- account deletion or privacy erasure;
- subscription cancellation, refunds or price changes;
- entitlement or Owner registry changes.

A future expansion to external or privileged actions requires a separate security review, explicit approval design and separate implementation.

## Infrastructure centre

The application health section reuses the existing authenticated Owner health projection and existing provider status checks.

Render service/deployment metadata uses a fixed service ID and fixed Render API endpoints. The optional server-only `RENDER_API_KEY` must be scoped to read-only service/deployment access. When it is missing, access is denied, or Render is unavailable, the UI reports not configured/unavailable; it never substitutes guessed values. The secret must be stored only in the Render environment, never in Git or a browser variable.

The cron inventory read model returns bounded Snoozer job metadata and up to 50 recent run records. It deliberately omits cron command text and arbitrary return messages. Public provider status is context only, not proof that Snoozer's own integration is healthy.

Supabase project management operations such as editing settings, running SQL or deploying provider configuration are not exposed in this Owner UI. Use the Supabase dashboard and the controlled release process for those operations.

## Financial centre

The reporting integration calls `premiumLiveReadConfig()`, which validates the existing LIVE Stripe key and Snoozer Stripe account ID. It verifies the account identity and uses read/list operations only.

- Active recurring subscriptions are normalised to monthly value from month/year price intervals and grouped by currency.
- Unsupported recurring items are excluded and counted.
- Paid invoices from the preceding 12 months are paginated up to a fixed maximum and grouped by their UTC paid month and currency.
- Pagination caps and unsupported recurring items make the relevant report explicitly partial.
- Invoice totals are gross paid invoice amounts before refunds and credit notes. They are not net settlement, bank payouts or profit.
- MRR is normalised recurring list-price value before subscription discounts/coupons and taxes, not cash received. Metered usage is excluded.
- The CSV export contains aggregate amounts only and does not export customer names, email addresses or payment details.

This reporting page does not create Checkout sessions, mutate subscriptions, issue refunds, update Stripe products/prices, change webhooks or grant/revoke Snoozer entitlements. Existing LIVE GBP prices, Checkout, customer access and webhook configuration must remain intact.

## Discord, Yapper and moderation

The unified community workspace reuses the current protected Discord, Yapper and support queue read models. Existing bot workers continue to use their own Render-held credentials and their existing service-role queue functions. The Owner website never receives bot tokens or writes directly to private bot tables.

Discord and Yapper remain separate providers with different API capabilities. The unified view is a navigation/monitoring layer; it is not a server rebuild tool. Existing announcements continue to use the canonical cross-platform announcement model and independent delivery receipts.

The moderation workspace preserves existing case, report, appeal and enforcement actions. The new search and view filters operate on the bounded records already returned by the protected moderation RPCs. All enforcement remains subject to the existing database AAL2 checks, audit records, appeal safeguards and provider-ban readiness requirements.

## Operational verification

For any release:
1. Run the repository's complete applicable CI workflow and inspect its component jobs, not just the aggregate status.
2. Verify the migration on disposable local Supabase before applying it to production.
3. Confirm production migration history records the new migration exactly once.
4. Verify the new RPCs have the intended grants and private tables remain inaccessible directly.
5. Verify an authenticated Owner can read the new pages and a non-Owner cannot.
6. Verify privileged changes are denied without active Owner AAL2 and generate audit events when successful.
7. Verify the automation cron row and one controlled due reminder on an approved disposable/test rule; inspect the run and notification records.
8. Verify Stripe reports against the existing Snoozer live account without creating or changing any financial object.
9. Verify Render metadata when a read-only API key is configured; otherwise record the integration as not configured.
10. Verify the deployed Render commit, application health, Checkout and the existing Discord/Yapper workers.
11. Record exact commit, CI jobs, migration version and deployment ID in `PROGRESS.md`.

A code path existing in Git does not prove that its external credential, provider permission or live integration is configured. Keep source, tests, hosted checks and operator confirmation distinct.
