# Architecture decisions

**Reviewed:** 2 December 2026

These decisions apply across the active Snoozer application. Extend established patterns rather than introducing competing sources of truth.

## Application and data

- Use the stateless Next.js App Router application with React and TypeScript. The main website runs as a Node service on Render.
- Supabase Auth, PostgreSQL and Storage are the platform data services. Timestamped SQL migrations own schema, grants, RLS and transactional invariants.
- Keep application tables in the private, unexposed snoozer schema wherever appropriate. Use narrowly scoped RPCs and database-enforced ownership; do not add broad table policies just to clear informational advisor notices.
- Every SECURITY DEFINER function must use a locked search_path and schema-qualified references. Review EXECUTE grants for anon, authenticated and PUBLIC every time a function is added or changed.
- Keep drafts private. Publishing creates an immutable snapshot and changes the active publication only after expected-revision and ownership checks.
- Keep account plans, feature entitlements, limits and quota checks in shared server/database policy. A disabled button is not authorization.
- Never rewrite a migration already applied to a shared or hosted project. Add a forward migration.

## Identity and authorization

- Validate the current identity using Supabase Auth on the server. Browser-supplied user IDs, profile IDs, local state and account selectors are not proof of ownership.
- Authenticated mutations must use verified identity/session helpers. Sensitive Owner mutations require an active AAL2 session.
- Use server-initiated OAuth with PKCE. Bind identity-link callbacks to the account that initiated the flow.
- Yapper Login is a separate Authorization Code + PKCE integration; it is not a Supabase OIDC provider.
- Keep service-role keys and provider secrets server-only. Never use NEXT_PUBLIC_ for secrets.

## Media and external integrations

- Use private Storage buckets and server-generated, non-overwriting upload paths.
- Bound request bodies and uploads, validate file signatures, re-encode images and retain database ownership/publication records.
- Public provider metadata requests may contact only fixed allow-listed provider APIs. Disable redirects, omit visitor credentials and headers, and use short timeouts and bounded responses.
- Custom domains require a fresh owner-scoped DNS challenge, verified provider association, safe public DNS answers and a pinned HTTPS marker check.
- Third-party embeds remain controlled by the provider. Do not simulate controls or promise availability that has not been verified.
- The Discord and Yapper community workers are optional child processes under the web service. They must not take down the website when a worker fails.

## Analytics and privacy

- Core profile analytics records aggregate view/click events and bounded traffic/device/campaign categories. It does not create persistent browser identities or claim unique-human counts.
- Honour Do Not Track and Global Privacy Control, exclude known crawlers and validated owner views, and keep country reporting a separate opt-in.
- Use UTC day/month boundaries and plan-bound retention. Explain that infrastructure-provider logs may have separate retention.
- A self-service snapshot or archive must describe its scope; do not represent it as a complete statutory data export without processor coverage.

## Billing

- Only Snoozer-owned Plus, Pro and Studio subscriptions are active subscription products.
- Verify Stripe signatures against bounded raw request bodies before processing. Use idempotent receipts, account/customer binding, provider read-back and reconciliation.
- Browser success pages never grant paid entitlements.
- General code or documentation work must not alter LIVE prices, account credentials, webhook configuration, payment gates, customer records or entitlements.

## Delivery and operations

- GitHub Actions is the pull-request quality gate. Review the actual job outcomes; a successful aggregate run can use a fast path that skips redundant full suites.
- The main Render service deploys from main. Feature branches are not production.
- The Status 2.0 frontend is a separate repository/service; its database schema and Owner controls live in the Snoozer Supabase project.
- Use disposable local Supabase for migration replay and provider tests. Never reset a hosted database.
- Before describing an integration as live, check the provider setting, worker flag, credentials and a real hosted journey where appropriate.
- Record the exact commit, test evidence and provider state. Keep source, local tests, CI, hosted verification and operator confirmation distinct.
