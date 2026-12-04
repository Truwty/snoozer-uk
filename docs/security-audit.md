# Snoozer security audit

**Review date:** 4 December 2026  
**Repository:** Truwty/snoozer-uk  
**Production project:** `snoozer-production` (`edgptbiwswcdmmxzwhxv`)  
**Reviewed release commit:** main commit `4a27770936628be835bc1c477f519796a4e5a070`  
**Release PR:** [#217 — Security & Codebase Remediation](https://github.com/Truwty/snoozer-uk/pull/217) — merged 4 December 2026  
**Main CI:** [run #47312299497](https://github.com/Truwty/snoozer-uk/actions/runs/47312299497) — successful on the exact merge commit  
**Main Render deploy:** `dep-dc98vrp5efls73aiscv0` — live on the exact merge commit  
**Scope:** repository inventory, high-risk application routes and Server Actions, Auth/OAuth, public profile/media delivery, database grants and function definitions, migration registry, CI, Render service metadata/logs, Supabase security/performance/health advisors, and connected production catalog queries.

## Executive result

The production project was ACTIVE_HEALTHY in eu-west-1 on PostgreSQL 17.12. The read-only database snapshot found:

- 213 application tables across `public` and `snoozer`; all 213 have RLS enabled.
- Zero direct table grants to `PUBLIC`, `anon`, or `authenticated` in those application schemas. There are also zero application-schema RLS policies; the current API boundary is server-mediated RPC access rather than browser table access.
- All 10 Storage buckets are private.
- 647 SECURITY DEFINER functions across `public` and `snoozer`; all 647 have an explicitly configured fixed `search_path`.
- 24 public-schema SECURITY DEFINER functions callable by `anon` and 255 callable by `authenticated`. These advisor counts are not 279 confirmed vulnerabilities: they include deliberately public catalogue/profile reads and signed-in RPCs that enforce identity, ownership, service-role or AAL2 checks. The exposed anonymous RPCs were reviewed individually; required public features were not bulk-revoked.
- Zero critical Supabase security findings.
- Performance notices before remediation: 51 foreign keys without a suitable leading-column index, 129 indexes reported unused, and one table without a primary key. After remediation: zero unindexed foreign keys and the missing primary key is present. The unused-index advisor now reports 193; this rose after the new FK indexes and primary key were created and have not yet accrued workload usage. Do not drop them based on an immediate post-migration snapshot. `snoozer.achievement_progress` had 333 rows before remediation. The new primary key is now present; all 333 IDs were verified non-null and unique after the migration, while the existing logical account/profile uniqueness indexes were retained.
- No active profile blocks or account restrictions at the query time; six published profiles were active.

This is a substantial code and configuration review, not an independent penetration-test certification. It does not prove Snoozer is free of vulnerabilities.

## Confirmed findings and remediation

### 1. Moderation was not consistently applied to public profile side channels

The main published-profile RPC already checks `snoozer.public_profile_blocked(profile_id,owner_id)`, but several separate public lookup paths did not apply that predicate. Those paths could continue resolving a profile's media, domain or metadata while the primary profile response was blocked.

The remediation adds the central predicate to public audio and background-video object lookups, Discord Presence, avatar scope, public gallery object resolution, custom-domain resolution, profile aliases, plan/effect tier lookup and public Owner-marker lookup. The private owner gallery preview path remains available to its owner. Public achievement holder statistics now count only awards marked public.

**Status:** applied to production as Supabase version `20261204094458` and verified. Audio, video, presence, avatar, gallery, domain, alias and public achievement predicates were checked against the live function definitions.

### 2. Discord worker called a missing Creator verification RPC

The connected Discord worker calls `discord_bot_creator_request_limited`, but that RPC was absent from the production catalogue. This caused Creator verification requests to fail. The replacement checks the linked Discord identity, requires the submitted Snoozer profile to belong to that linked account, serialises requests by Snoozer account, and enforces the pending/approved/seven-day cooldown rules. Execute permission is service-role-only.

Ticket preflight alone was not a sufficient abuse boundary. The replacement ticket-open operation enforces the 60-second cooldown inside the same transaction, under the existing advisory lock.

**Status:** applied with regression coverage as Supabase version `20261204094458`; the live Creator RPC is service-role-only and the ticket cooldown is present in the production function.

### 3. OAuth identity-link callback binding

The production Auth logs recorded Discord identity-link attempts returning `404: Manual linking is disabled`. This is a Supabase Auth project setting, not a database migration.

The application flow is also being hardened: the pending OAuth flow now stores the expected user ID in a short-lived HttpOnly cookie. Google and Discord linking callbacks verify both the pre-exchange authenticated user and the returned OAuth user against that value. Discord linking also verifies the selected profile belongs to the initiating signed-in account before starting the provider flow.

**Status:** code hardening is in the remediation branch. Supabase manual identity linking remains disabled in project settings and must be enabled in the Supabase Dashboard before Discord linking can succeed. Do not treat a redirect or successful callback response as proof that the provider link was made.

### 4. Database integrity and query support

The remediation adds a UUID primary key to `snoozer.achievement_progress` while retaining its existing account/profile natural and partial-unique indexes. It also adds missing foreign-key indexes only when no valid, ready, non-partial, non-expression index covers the complete leading FK column set. It does not drop the 129 indexes reported unused.

**Status:** applied as Supabase version `20261204094542`. All 333 existing rows were retained; all 333 IDs are non-null and unique; the primary key and both existing logical uniqueness indexes are present. The post-migration catalog check reports zero unindexed foreign keys in `public` and `snoozer`.

### 5. Function permissions

The private `snoozer.retire_profile()` trigger function had a `PUBLIC EXECUTE` ACL. The schema itself is not USAGE-granted to the API roles and the function is a trigger target, so no exploit was confirmed. The remediation explicitly revokes `PUBLIC`, anon and authenticated execute privileges without affecting its trigger.

Other anonymous and authenticated SECURITY DEFINER grants were reviewed in context. The 24 anon-callable functions have an explicit empty `search_path` and were confirmed read-only; no anonymous RPC body contained a write statement. The authenticated-callable functions include both user-scoped account operations and Owner-only operations. The inspected mutating paths use verified-session/identity helpers, including `snoozer.privacy_actor()`, `snoozer.verified_user()`, `public.assert_community_owner_aal2()` and `public.assert_status_owner_aal2()`. The Owner helpers explicitly require `auth.uid()`, platform-owner status and AAL2. No broad revoke was made because it would break intended published-profile, campaign, seasonal, leaderboard, account and Owner RPCs.

**Status:** applied and verified in production: `PUBLIC` execute is false and the retirement trigger remains present.

### 6. Request cancellation and aborted streams

The shared Supabase fetch wrapper previously replaced the caller's AbortSignal with its own timeout signal. The new `withAbortTimeout` helper combines caller cancellation with a bounded timeout, preserving both cancellation semantics and the 8-second upstream ceiling. The Discord Presence ingest route now catches a request body stream abort and returns HTTP 408 instead of allowing a rejected reader promise to escape.

Render logged Node `Error: aborted` / `ECONNRESET` exceptions, but there were no matching 5xx request records in the reviewed request-log window. Several Supabase statement timeout events were also present. The source changes improve cancellation handling, but the exact peer that closed the web requests has not been proven; errors have not been suppressed.

**Status:** merged and deployed in PR #217. The updated application started cleanly and passed its internal web readiness check. The precise source of the historical `Error: aborted` / `ECONNRESET` messages has not been proven; continue monitoring rather than suppressing those errors.

### 7. CI validation bypass

The previous post-merge CI fast path trusted any successful check named `validate` on the associated PR head. It now scopes the skip to a completed successful run of this exact CI workflow, triggered by `pull_request`, on the exact PR head SHA, and verifies its successful `validate` job. The workflow has the `actions: read` permission needed for this lookup.

The disposable CI database also gets a temporary pg_cron catalogue fixture with the existing production job IDs; the fixture is created only inside the runner and does not change repository migrations or production cron jobs.

**Status:** full PR validation [#47311618048](https://github.com/Truwty/snoozer-uk/actions/runs/47311618048) completed successfully on exact tested PR head `c9974801a155f05ea0508b0382866f3cd18fe69d`; security/quality, all five browser shards and aggregate `validate` passed. The post-merge run [#47312299497](https://github.com/Truwty/snoozer-uk/actions/runs/47312299497) also completed successfully on merge commit `4a27770936628be835bc1c477f519796a4e5a070`. The PR run included full-history Gitleaks, dependency/policy audit, ESLint, TypeScript, unit/database tests and all five Playwright shards.

## Migration history reconciliation

The production migration registry now contains 241 versions. The remediation branch now contains 241 migration files, all aligned to the live version timestamps:

- All 241 production migration version numbers are represented in the repository and match the remote version set exactly.
- The three applied production migrations previously absent from Git were restored using the SQL stored in the production migration registry.
- Timestamp mismatches were corrected using the exact applied SQL statements.
- Duplicate applied historical archive versions are both retained because production records both timestamps.
- Three repository-only migrations that would reintroduce superseded/retired behaviour were removed.
- The two new migrations have been applied and recorded as `20261204094458_profile_media_moderation_discord_rate_limits` and `20261204094542_achievement_progress_primary_key_and_fk_indexes`.
- The remote registry retains the historical display name `20261203125000_cosmetic_dispute_reinstatement` for version `20261203131457`, while the repository filename uses the assigned version prefix and shortened descriptor. The migration version itself matches; this metadata label does not represent a pending schema change.

Both approved forward-only migrations have been applied and verified. The local repository filenames have been renamed to the exact production-assigned versions. No other pending application migrations remain. Do not use an unreviewed bulk `db push` to reconcile migration history.

## Release verification — 4 December 2026

PR #217 was squash-merged as `4a27770936628be835bc1c477f519796a4e5a070`. GitHub main-branch CI run #47312299497 passed on that exact SHA. Render deploy `dep-dc98vrp5efls73aiscv0` finished with status `live` on the same SHA at 10:05:52 UTC. The new instance logged `Web service health check passed`, then started the Discord worker and Yapper worker. Discord opened its Gateway WebSocket; Yapper registered 28 commands, came online and began event polling.

The production startup billing audit reported Checkout enabled, all six live prices verified, the Stripe account verified and the billing portal verified. No checkout, price, customer, subscription or entitlement data was changed by this remediation.

The separate Status project also contains the canonical public-profile probe fix (commit `f1bf1be0cfa7ac66b77efd83a6dc6a0aaebe5005`); its later main commit `5a615d5affad52d13cb23024b098327eca78583a` retains the fix. Status CI run [#47315927856](https://github.com/Truwty/snoozer-status/actions/runs/47315927856) passed, and Render deploy `dep-dc99ajlg1s2s73aceucg` is live on that exact commit. The scheduled profile probes after the canonical-path correction remain slow: in the 10:00–10:30 UTC window, 4 of 6 profile checks were classified degraded (average 2.290s, maximum 2.974s), and 1 of 6 billing checks was classified degraded (average 1.702s, maximum 2.210s). The 10:30 UTC profile probe took 2.651s and billing took 2.210s; both returned HTTP 200. Website, readiness, authentication, database, media storage, plans and community returned operational HTTP 200 results in that sample. There were zero active incidents and zero active maintenance windows. Because the monitor threshold is 2 seconds, profile and occasional billing latency remain open performance observations; the canonical-path change removed an unnecessary casing redirect but did not eliminate every slow probe.

The application Render deployment emitted its own internal startup/readiness success. Direct external HTTP probing was not available from this execution environment because public DNS resolution failed here; this audit does not claim an independently completed external browser smoke test.

## Controls confirmed during application review

The inspected source contains appropriate safeguards including server-side Supabase Auth identity validation, PKCE OAuth callbacks, separate HttpOnly account-session slots, MFA/AAL2 requirements for privileged Owner actions, ownership checks, bounded request bodies, private Storage paths, signed webhook validation and billing read-back. Stripe billing records, prices, subscriptions, checkout and entitlement data have not been modified.

All 22 API route files, 38 Server Action files, 15 worker files and the repository's 943-file tracked tree were inventoried. High-risk Auth, billing, media, profile, Owner, integration and worker paths were inspected directly. This was not a literal line-by-line manual review of all 943 files; automated secret/dependency/lint/type/unit/browser coverage is part of the final verification.

## Operator settings and deployment items still outstanding

1. **Supabase manual identity linking:** disabled according to Auth logs. Enable the Manual Linking option in the Supabase project's Authentication configuration. Documentation: https://supabase.com/docs/guides/auth/auth-identity-linking
2. **Supabase leaked-password protection:** still disabled according to the current Security Advisor. Enable it in Auth settings if the project's plan supports it. Documentation: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection
3. **Render health-check metadata:** the connected service API still reports an empty health-check path while `render.yaml` specifies `/health/live`. The route exists and the app's startup self-check passes, but the provider-level setting remains discrepant. The connected Render actions do not expose a service-config update operation.
4. **Generated Render hostname:** the main service still has its historical staging-labelled generated hostname. The canonical public site is `https://snoozer.uk`; do not claim that generated slug has been renamed.
5. **Public-profile performance:** the separate Status monitor still occasionally classifies the public profile probe as degraded (>2 seconds) after the canonical URL correction. Investigate Next.js SSR and the serial/parallel Supabase RPC fan-out; do not raise the alert threshold simply to hide the latency.

## Verification limits

- No independent external penetration test was conducted.
- No production backup/restore rehearsal was evidenced.
- The Render `ECONNRESET` origin is not conclusively identified.
- The Supabase Auth manual-linking and leaked-password settings require dashboard access not exposed by the connected database actions.
- Render's connected tools could read but not update the provider-level service health-check field.
- A successful CI run is release evidence, not a guarantee of security.

## Re-audit triggers

Repeat the relevant checks after changes to Auth settings, RPC grants, RLS/Storage, public profile publication, moderation, billing, Owner actions, custom domains, external workers, production migrations or Render configuration.
