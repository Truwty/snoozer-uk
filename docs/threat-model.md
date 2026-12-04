# Snoozer security threat model

**Reviewed:** 4 December 2026  
**Scope:** main web application, production Supabase project, private media, billing, public profile side channels, Owner controls, Discord/Yapper workers, custom domains, Render deployment and GitHub Actions.

## Security objectives

1. A user can read or change only their own private data, except intentionally public published profile content.
2. A blocked or restricted profile is not discoverable through a parallel media, domain, alias, presence, tier or metadata endpoint.
3. Drafts, private media, account records, notifications and Owner operations remain protected.
4. Subscription access changes only after provider-verified billing and database reconciliation.
5. User-controlled profile content cannot become executable code or an arbitrary server-side network request.
6. OAuth identity linking cannot switch the authenticated Snoozer user during a callback.
7. Optional presence and analytics disclose only documented, creator/visitor-approved data.

## Assets and trust boundaries

| Asset | Boundary |
| --- | --- |
| Supabase Auth identity, refresh tokens and MFA | Browser/Auth to server; validate current identity and AAL |
| Drafts and account records | Authenticated server to private Supabase schema/RPC |
| Published profiles | Immutable publication snapshot and bounded public projection |
| Profile media and metadata | Private Storage; service-side object lookup with publication and moderation checks |
| Billing | Stripe signed webhook, provider read-back and server-side reconciliation |
| Owner controls | Verified Owner identity and active AAL2 session |
| Discord Presence | Verified linked identity, same-user OAuth callback, explicit profile consent and HMAC-signed worker ingest |
| Yapper bot | Server-only bot token, event polling and service-role-scoped persistence |
| Custom domains | Owner DNS challenge, provider association, public DNS and pinned HTTPS marker |
| CI and release | Pull-request checks, exact-SHA validation and main-only Render deploy |

## Main threats and controls

### Account takeover and OAuth confusion

Threats include credential stuffing, phishing, stolen refresh tokens, malicious callbacks and accidental identity switching.

Controls include server-side Supabase Auth validation, PKCE, separate HttpOnly account-session slots, a short-lived pending-user binding for identity-link flows, verification of the initiating and returned user IDs, verified email and optional TOTP MFA. Sensitive Owner actions require an active AAL2 session.

Residual dependency: Supabase Auth provider settings, leaked-password protection, email delivery and provider rate limits are not fully controlled by application code. Production currently reports manual identity linking disabled; the Discord link flow will fail until the Supabase Auth Manual Linking option is enabled. Leaked-password protection is also reported disabled by the advisor.

### Broken access control and public profile side channels

Threats include IDOR, forged account IDs, unsafe RPC grants, missing RLS and data disclosure after a moderation block.

Controls include private application schema boundaries, verified-owner RPCs, server-side identity derivation and AAL2 for sensitive Owner writes. The 4 December production catalog query found 213 RLS-enabled application tables and no direct API-role table grants in `public` or `snoozer`. This is why the RLS/no-policy advisor notices must not be “fixed” with broad policies.

A gap was identified in media/metadata side channels that used publication references without consistently applying the central profile block predicate. The production migration `20261204094458` now extends the same moderation predicate to public audio/video, Discord presence, avatar/gallery, custom-domain, alias, plan-tier and Owner-marker lookups. It also excludes individually hidden achievements from public aggregate holder counts; live function definitions were verified after application.

### Database privileges and SECURITY DEFINER functions

Threats include unintended EXECUTE grants, search-path substitution and privilege escalation.

The production snapshot contains 647 SECURITY DEFINER functions in the application schemas; all have a fixed `search_path`. Supabase warns on 24 anonymous and 255 authenticated callable public RPCs. These are not automatically vulnerabilities: exposed functions include public catalogue/profile readers and signed-in functions with explicit identity, ownership, service-role or AAL2 checks. The grants were reviewed in context, and the remediation avoids revoking intentional public site functionality in bulk.

One private trigger function, `snoozer.retire_profile()`, has an unnecessary PUBLIC EXECUTE ACL. Migration `20261204094458` has revoked it from PUBLIC/anon/authenticated; the trigger remains intact in production.

### Media and file handling

Threats include malformed files, overwrite attacks, path traversal, abandoned uploads and private-media disclosure.

Controls include private Storage buckets, server-generated paths, non-overwriting upload flows, content/size checks, image processing, owner-scoped references and authenticated exports. All 10 production Storage buckets report private. Public media is served through narrow server-controlled routes instead of making buckets public.

Residual risk: file signature and image decoding are not a full malware scanning service. Provider quota and cleanup backlogs still need monitoring.

### Billing and entitlement integrity

Threats include forged or replayed events, out-of-order provider messages, cross-account binding, test/live confusion and browser-based entitlement manipulation.

Controls include raw-body signature verification, event receipts, provider read-back, account/customer/session binding and reconciliation. LIVE payments are Snoozer-owned subscriptions. Do not change live prices, payment gates or customer entitlements during unrelated remediation. No billing data or live payment settings have been modified by this programme.

### Public content, embeds and external requests

Threats include stored XSS, unsafe outbound links, SSRF, malicious widget payloads and third-party tracking.

Controls include plain-text profile content, no arbitrary user HTML/CSS/JS, CSP, fixed provider hosts, disabled redirects, short request timeouts and bounded response bodies. Custom-domain checks validate the requested hostname and public IP before the pinned HTTPS challenge.

Visitors can still choose to navigate to creator-supplied external sites. Third-party embeds can expose visitor network/device information to their provider; Snoozer does not control those provider policies.

### Analytics and privacy

Threats include visitor re-identification, cross-profile tracking, misleading unique-visitor claims and retention mistakes.

Core reporting stores aggregate profile/day events, fixed traffic categories and broad device groups. It does not create persistent visitor IDs or fingerprint browsers. Counts remain approximate event totals, not unique people. Country reporting is separate and opt-in.

### Community workers and automation

Threats include leaked bot tokens, duplicated Gateway workers, unbounded event retries, unsafe moderator actions and accidental server structure deletion.

Discord and Yapper workers use separate server credentials and flags. A verified database RPC now enforces a Creator request cooldown by Snoozer account; ticket creation checks its cooldown inside the create transaction. A localStorage visitor UUID is not identity proof and must not be treated as a durable anti-abuse boundary.

Render logs showed intermittent Supabase statement timeouts and aborted requests. The shared fetch helper now preserves caller AbortSignals while retaining a bounded timeout; the Discord Presence ingest route catches aborted request bodies and returns 408. Render `ECONNRESET` entries did not correlate with 5xx request records in the checked window, so the source of those peer resets remains unproven. Do not suppress abort errors globally.

### Supply chain and deployment

Threats include dependency compromise, secret leakage, excessive CI token permissions and accidental production deployment from an unreviewed branch.

Controls include full-history Gitleaks, dependency and policy audit, ESLint, TypeScript, unit/database tests and five Playwright shards. The post-merge fast path now requires a successful run of the exact CI workflow for the exact PR head SHA and checks its aggregate `validate` job. All tests must complete successfully on the final PR head before merge.

## Data integrity and performance

The current production performance advisor reports 51 foreign keys without covering indexes, 129 unused indexes and one table without a primary key. Migration `20261204094542` added a UUID primary key to `snoozer.achievement_progress` while retaining the existing logical uniqueness rules, and created FK indexes only where no valid, ready, non-partial, non-expression index covered the full leading key columns. It did not drop “unused” indexes. Production verification confirms 333 rows retained, 333 unique IDs, both original logical indexes present, and zero remaining unindexed application foreign keys.

## High-priority operator actions

- Enable Supabase Auth Manual Linking to restore Discord/Google identity-link functionality.
- Enable leaked-password protection if available on the current Supabase plan.
- Reconcile the Render service health-check metadata with `/health/live`.
- Complete a production backup/restore rehearsal.
- Arrange an independent security assessment if the platform's risk and scale justify it.

See [security audit](security-audit.md) for the production snapshot, remediation status and limitations.
