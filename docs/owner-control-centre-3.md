# Owner Control Centre 3.0

**Status:** Complete and deployed
**Release branch:** `main`
**Scope:** The approved 14-phase Owner Control Centre rebuild.

## Production baseline

- Application repository: \`Truwty/snoozer-uk\`
- Production Render web service: \`snoozer-uk-production\` (\`srv-dbts6jon74is73en2rjg\`)
- Render region: Frankfurt
- Production Supabase project: \`edgptbiwswcdmmxzwhxv\`
- Database engine: PostgreSQL 17
- Initial baseline: 217 production migrations, latest `20261202135726` (`cross_platform_community_notifications`).
- Owner 3.0 and the dispatch-claim hotfix are now applied (see production migration verification below).
- The production application auto-deploys from \`main\`; this branch is isolated until merge.

## Preservation requirements

- Keep Owner registry authorization and AAL2 mutation gates.
- Keep existing Stripe products, Premium subscriptions, valid checkout paths and entitlements intact.
- Keep the existing Discord and Yapper child-worker arrangement.
- Do not display service-role keys, bot tokens, OAuth secrets or mail credentials.
- Do not treat a missing heartbeat or failed query as a healthy/zero state.
- Do not replay migrations already recorded in production.
- Do not destructively rebuild Discord or Yapper server structures from the web UI.

## Implementation notes

The current production database already contains the cross-platform community data structures and the recorded migration history shows the community notification migration is applied. Owner 3.0 adds one migration containing ten Owner-checked SECURITY DEFINER read models. Direct access to private bot, identity, billing and Owner tables remains revoked; the web app calls the read models through the authenticated Owner session.

The completed implementation includes:
- A redesigned Owner command-centre homepage using existing platform overview, 30-day analytics, recent profile and audit RPCs.
- A revised searchable navigation with Discord, Yapper and support destinations.
- A Discord operations inventory backed by existing Discord resources, jobs, tickets, moderation, appeals, creator verification, events, backups and interaction receipts.
- A Yapper operations inventory backed by existing Yapper resources, state, tickets, announcements, moderation, appeals and backups.
- A consolidated read-only support inbox across the existing Discord and Yapper ticket records.
- A responsive violet/obsidian Owner design layer.

## Current capability boundaries

The support inbox supports Owner replies through an AAL2-gated, audited outbox. The existing Discord and Yapper workers deliver replies with their own Render-held credentials; a reply is marked delivered only after a provider message ID is recorded. The Owner website never receives bot credentials or writes directly to private bot tables.

The Owner registry remains read-only. Grant/revoke controls are deliberately withheld until a dedicated atomic database function can check AAL2, verify target accounts, record audit history, prevent self-removal and protect the final Owner.

The billing overview reports entitlement and verified purchase records, not gross subscription revenue or MRR. The local ledger does not contain complete invoice-line amounts and billing periods; Stripe remains the authoritative source for cash revenue.

Worker database timestamps are evidence of persisted activity, not proof of a live provider connection. The dashboard labels those timestamps accordingly.

## Release verification

- PR #196 merged Owner Control Centre 3.0 to `main` as `b02d2887547a14d94277075398906e6fa272ebdb`.
- PR #201 merged Yapper worker failure isolation to `main` as `83cffcc9b8e05f2843fe4abd63d8a607d03f0254`.
- Final GitHub Actions checks passed on the latest main commit: combined `validate`, security/quality, and all five Playwright shards.
- Render deployment `dep-dc85m36j4ubc73f6csvg` is `live` on `83cffcc9b8e05f2843fe4abd63d8a607d03f0254`.
- Render production build compiled Next.js, passed TypeScript, generated the Owner routes and pruned dependencies with zero reported vulnerabilities.
- Startup health passed; the Premium startup check confirmed checkout enabled and all six configured prices verified.
- Discord Gateway reached READY and the configured guild was listed. Yapper started online, refreshed all 12 startup panels, and began event polling.

## Additional command and attention workflows

The release also includes:
- A bounded 7/30/90-day analytics range using the existing Owner analytics RPC (which clamps to 1–90 days), an accessible daily view chart, aggregate totals and a semantic UTC table.
- A Ctrl+K command palette for navigation across all existing Owner destinations.
- A cross-platform attention inbox combining pending first-party moderation/privacy records, failed announcement/bot queues, public status bug reports and active public incidents.
- Query failures are counted separately from zero-result queues. The inbox does not perform or pretend to perform actions; it links into the existing workflow pages.


## Billing and Owner registry safeguards

The released implementation also includes:
- A billing overview based on active entitlement grants, current Premium price mappings, checkout reconciliation records, invoice holds and verified cosmetic purchase records.
- Explicit separation between product entitlements and actual cash revenue. Gross subscription revenue and MRR are not reported because the current local database does not hold a complete invoice-line ledger.
- A read-only Owner registry view. No grant/revoke mutation is exposed until an atomic audited database operation can enforce AAL2, verified targets, self-removal protection and last-Owner protection.


## Global record search

The Owner utility bar now includes a global record search that reuses the existing paginated account and profile inventory RPCs and searches Discord/Yapper ticket subjects or exact identity references. Ticket bodies and private staff notes are deliberately excluded from the search index.


## Linked identity administration

The final identity view adds:
- A read-only \`/owner/identities\` inventory of explicit Discord Presence links and Yapper OAuth identity records.
- Per-account linked identity information on the Owner user detail page.
- Exact external-ID, Snoozer account-ID and Yapper username/display-name search.
- A visible distinction between real database relationships and unverified name/avatar matches.
- No OAuth or bot credentials, access tokens or provider secrets are exposed.


## Private data access correction

A production permission review confirmed that \`service_role\` and authenticated client roles do not have direct SELECT access to the private bot, billing, Owner-registry or identity tables. The Owner 3.0 pages therefore do not query those tables directly.

Migration \`20261202174056_owner_control_centre_3_read_models.sql\` adds ten \`SECURITY DEFINER\` RPCs. Each invokes \`snoozer.admin_actor(false)\` before reading private records. Execute is revoked from public, anon and service_role and granted only to authenticated; the functions are called with the active Owner session. The migration does not widen table grants, expose provider secrets or alter Stripe entitlements.

The global search ticket query excludes ticket bodies; the separate Owner support queue uses the protected read model. Account-level Discord/Yapper identity details and the full identity inventory also use Owner-checked RPCs.

## Production migration and privilege verification

Production migrations are applied and recorded as follows:

| Migration file | Recorded production version | Purpose |
|---|---:|---|
| `20261202174056_owner_control_centre_3_read_models.sql` | `20261202174056` | Ten Owner-checked private read RPCs |
| `20261202174104_owner_community_dispatch.sql` | `20261202174104` | AAL2 Owner reply outbox, worker claim/finish, idempotency and delivery history |
| `20261202174757_fix_owner_dispatch_claim_cte.sql` | `20261202174757` | Correct PostgreSQL data-modifying CTE placement in the worker claim RPC |

Production privilege checks confirmed that the private outbox is not directly readable by `service_role` or `authenticated`; Owner enqueue and read-history RPCs are authenticated-only; and worker claim/finish RPCs are service-role-only. No direct grants were added to private bot, identity, billing or Owner tables. The outbox was empty at final verification.

## Owner support reply dispatch

The Owner support inbox now supports ticket replies through a private worker outbox:
- An authenticated Owner server action queues replies through \`owner_community_dispatch_create\`, which enforces AAL2 and writes the Owner audit event in the same transaction.
- The existing Discord community worker and Yapper bot each poll only their own registered server queue using their existing service-role credentials.
- Provider messages include a stable dispatch marker. A retry checks recent channel messages for that marker before posting again.
- The provider must return a message ID before the finish RPC marks the reply delivered and appends the reply to the ticket transcript.
- Failed deliveries retry with backoff and stop after three attempts; terminal failures are audited and remain visible in the dispatch queue.
- Bot tokens remain exclusively in the existing Render worker environment. The Next.js app never holds provider credentials or writes to the bot ticket tables directly.


## Support inbox transcript and delivery status

The support inbox now displays a bounded recent transcript per ticket and joins the most recent Owner dispatch records through \`owner_community_dispatch_recent\`. It distinguishes queued, processing, delivered and failed states. Only a persisted provider message ID with a delivery timestamp is presented as delivered. Delivery history is marked unavailable separately if its read model fails.


### Duplicate-submit and worker-crash safeguards

Each rendered support reply form carries a fresh UUID idempotency token. The outbox has a unique `(actor_id, request_token)` constraint, and repeated posts with the same form token return the original dispatch rather than queueing a second provider message. Expired processing leases at the three-attempt ceiling are moved to a terminal failed state and audited, rather than remaining stuck as `processing`.


## Production dispatch hotfix

The initial Owner 3.0 deploy exposed a PostgreSQL limitation in the worker claim query: a data-modifying CTE was nested inside a RETURN expression. Forward migration `20261202174757_fix_owner_dispatch_claim_cte.sql` rewrote the operation as a top-level CTE statement, retained the three-attempt abandoned-lease audit, and preserved service-role-only claim access. It is applied in production (recorded version `20261202174757`). Post-fix Render logs show Discord Gateway READY and Yapper event polling without further claim-RPC errors.

## Yapper worker isolation hardening

The Yapper main event loop now catches Owner outbox polling errors separately from normal event polling. A temporary issue in the Owner support dispatch queue is logged and deferred; it cannot abort ordinary Yapper event handling or delay the next event poll.


## Final deployment record

- Render service: `snoozer-uk-production` (`srv-dbts6jon74is73en2rjg`), Frankfurt.
- Latest deployed commit: `83cffcc9b8e05f2843fe4abd63d8a607d03f0254`.
- Latest deployment: `dep-dc85m36j4ubc73f6csvg`, status `live`, completed 2 December 2026 at 17:56:56 UTC.
- Runtime logs confirm Next.js ready on port 10000; web startup health passed; Premium checkout remained enabled with all six prices verified; Discord Gateway READY; Yapper online and event polling started.
- No real customer support message was sent as a deployment test; the dispatch queue was empty at cutover.
