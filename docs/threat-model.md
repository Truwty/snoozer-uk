# Snoozer security threat model

**Reviewed:** 2 December 2026  
**Scope:** main web application, production Supabase project, private media, billing, public provider integrations, Discord/Yapper workers, Status 2.0 integration and GitHub Actions.

## Security objectives

1. A user can read or change only their own private data, except for intentionally public published profile content.
2. Drafts, private media, account records, notifications and Owner operations remain protected.
3. Subscription access changes only after provider-verified billing and database reconciliation.
4. User-controlled profile content cannot become executable code or an arbitrary server-side network request.
5. A public request or optional worker cannot disclose credentials or bypass database ownership and authorization checks.
6. Analytics and optional presence features disclose only the documented, creator/visitor-approved data.

## Assets and trust boundaries

| Asset | Boundary |
| --- | --- |
| Supabase Auth identity, refresh tokens and MFA | Browser/Auth to server; validate active identity and AAL |
| Drafts and account records | Authenticated server to private Supabase schema/RPC |
| Published profiles | Immutable publication snapshot and bounded public projection |
| Media | Signed upload to private Storage; server validates, commits and serves published references |
| Billing | Stripe signed webhook, provider read-back and server-side reconciliation |
| Owner controls | Verified Owner identity and active AAL2 session |
| Discord Presence | Verified linked identity, explicit profile consent and HMAC-signed worker ingest |
| Yapper bot | Server-only bot token, event polling and service-role-scoped persistence |
| Custom domains | Owner DNS challenge, provider association, public DNS and pinned HTTPS marker |
| Status page | Separate Render frontend and narrowly scoped status/readiness/database probes |
| CI and release | Pull-request checks, reviewed main merge and main-only Render deploy |

## Main threats and controls

### Account takeover and OAuth confusion

Threats include credential stuffing, phishing, stolen refresh tokens, malicious callbacks and accidental identity switching.

Controls in source include server-side Supabase Auth validation, PKCE callbacks, same-initiating-account checks for linking, optional TOTP MFA, one-time recovery codes and session management. Privileged Owner actions require an active AAL2 session.

Residual dependency: Supabase Auth provider settings, leaked-password protection, email delivery and rate limits are not fully controlled by application code. The current production advisor reports leaked-password protection disabled.

### Broken access control and database exposure

Threats include IDOR, forged account IDs, unsafe RPC grants, missing RLS and privilege escalation.

Controls include private application schema boundaries, verified-owner RPCs, server-side identity derivation and AAL2 for sensitive Owner writes. The 2 December production SQL query found no direct anon/authenticated table grants in public or snoozer. It found 554 SECURITY DEFINER functions with configured search_path, including functions deliberately callable by API roles. Their grants and bodies require ongoing review; the security advisor reports 19 anon-executable and 196 authenticated-executable SECURITY DEFINER functions.

RLS-enabled tables without policies are not automatically exposed when API roles have no direct table grants, but schema/table grants must be rechecked after migrations.

### Media and file handling

Threats include malformed files, overwrite attacks, path traversal, abandoned uploads and private-media disclosure.

Controls include private Storage buckets, server-generated paths, non-overwriting upload flows, content/size checks, image processing, owner-scoped references and authenticated exports. All 10 buckets in the connected production project reported private on 2 December.

Residual risk: file signature and image decoding are not a full malware scanning service. Provider quota and cleanup backlogs still need monitoring.

### Billing and entitlement integrity

Threats include forged or replayed events, out-of-order provider messages, cross-account binding, test/live confusion and browser-based entitlement manipulation.

Controls include raw-body signature verification, event receipts, provider read-back, account/customer/session binding and reconciliation. LIVE payments are Snoozer-owned subscriptions only. Sandbox and donation receipts are separate. Do not change live prices, payment gates or customer entitlements during unrelated work.

### Public content, embeds and external requests

Threats include stored XSS, unsafe outbound links, SSRF, malicious widget payloads and third-party tracking.

Controls include plain-text profile content, no arbitrary user HTML/CSS/JS, CSP, fixed provider hosts, disabled redirects, short request timeouts and bounded response bodies. Custom-domain checks validate the requested hostname and public IP before the pinned HTTPS challenge.

Visitors can still choose to navigate to creator-supplied external sites. Third-party embeds can expose visitor network/device information to their provider; Snoozer does not control those provider policies.

### Analytics and privacy

Threats include visitor re-identification, cross-profile tracking, misleading unique-visitor claims and retention mistakes.

Core reporting stores aggregate profile/day events, fixed traffic categories and broad device groups. It does not create persistent visitor IDs or fingerprint browsers. Do Not Track and Global Privacy Control are honoured by the event intake described in analytics.md. Counts remain approximate event totals, not unique people. Country reporting is separate and opt-in.

### Community workers and automation

Threats include leaked bot tokens, duplicated Gateway workers, unbounded event retries, unsafe moderator actions and accidental server structure deletion.

Discord and Yapper workers use separate server credentials and flags. They can run as child processes of the main web service and may sleep/restart with the Free web service. The optional standalone Discord worker blueprint must not be used at the same time as the embedded worker with the same bot credentials. Yapper /snoozer-setup is destructive and must not be used as a routine repair command; use its non-destructive rebuild command where appropriate.

### Supply chain and deployment

Threats include dependency compromise, secret leakage, excessive CI token permissions and accidental production deployment from an unreviewed branch.

Controls include npm audit policy, full-history Gitleaks in CI, pinned GitHub Actions, minimum workflow permissions, pull-request validation and main-branch deployments. A merged-main CI fast path can skip redundant tests after a successful PR validate job; inspect job-level results rather than relying only on the aggregate status.

## High-priority residual actions

- Enable Supabase leaked-password protection where plan support allows.
- Review all SECURITY DEFINER EXECUTE grants, especially the API-role warnings and the PUBLIC ACL on snoozer.retire_profile().
- Reconcile the Render health-check setting with render.yaml.
- Complete a production backup/restore rehearsal.
- Arrange an independent security assessment if the platform's risk and scale justify it.

See [security audit](security-audit.md) for the current production snapshot and limitations.
