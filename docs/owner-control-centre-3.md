# Owner Control Centre 3.0

**Status:** In implementation — protected read models added, full release validation pending  
**Branch:** \`feature/owner-control-centre-3\`  
**Scope:** The approved 14-phase Owner Control Centre rebuild.

## Production baseline

- Application repository: \`Truwty/snoozer-uk\`
- Production Render web service: \`snoozer-uk-production\` (\`srv-dbts6jon74is73en2rjg\`)
- Render region: Frankfurt
- Production Supabase project: \`edgptbiwswcdmmxzwhxv\`
- Database engine: PostgreSQL 17
- Recorded production migrations at initial inspection: 217
- Latest recorded production migration at initial inspection: \`20261202135726\` (\`cross_platform_community_notifications\`)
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

The first implementation pass adds:
- A redesigned Owner command-centre homepage using existing platform overview, 30-day analytics, recent profile and audit RPCs.
- A revised searchable navigation with Discord, Yapper and support destinations.
- A Discord operations inventory backed by existing Discord resources, jobs, tickets, moderation, appeals, creator verification, events, backups and interaction receipts.
- A Yapper operations inventory backed by existing Yapper resources, state, tickets, announcements, moderation, appeals and backups.
- A consolidated read-only support inbox across the existing Discord and Yapper ticket records.
- A responsive violet/obsidian Owner design layer.

## Known capability boundary

The existing worker stores and RPCs do not provide a safe website-to-worker dispatch contract for every provider action. The unified support inbox is intentionally read-only in this first pass; it must not claim a reply, assignment, close or moderation action has been sent unless the appropriate worker has performed it and returned a persisted result. A later action-dispatch extension must add idempotent job receipts, actor identity, AAL2 checks and worker-side provider confirmation.

Worker database timestamps are evidence of recent persisted activity, not proof of a live provider connection. The dashboard labels those timestamps accordingly.

## Release gates

- Fresh CI on the feature branch.
- Relevant Owner route browser tests.
- Security check of service-role reads and Owner gating.
- Supabase migration comparison before any future schema change.
- PR review and merge to \`main\`.
- Render production deploy and live Owner acceptance.


## Additional command and attention workflows

The next implementation pass adds:
- A bounded 7/30/90-day analytics range using the existing Owner analytics RPC (which clamps to 1–90 days), an accessible daily view chart, aggregate totals and a semantic UTC table.
- A Ctrl+K command palette for navigation across all existing Owner destinations.
- A cross-platform attention inbox combining pending first-party moderation/privacy records, failed announcement/bot queues, public status bug reports and active public incidents.
- Query failures are counted separately from zero-result queues. The inbox does not perform or pretend to perform actions; it links into the existing workflow pages.


## Billing and Owner registry safeguards

Further implementation adds:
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

Migration \`20261202170000_owner_control_centre_3_read_models.sql\` adds ten \`SECURITY DEFINER\` RPCs. Each invokes \`snoozer.admin_actor(false)\` before reading private records. Execute is revoked from public, anon and service_role and granted only to authenticated; the functions are called with the active Owner session. The migration does not widen table grants, expose provider secrets or alter Stripe entitlements.

The global search ticket query excludes ticket bodies; the separate Owner support queue uses the protected read model. Account-level Discord/Yapper identity details and the full identity inventory also use Owner-checked RPCs.

## Database release gate

- Migration has been added to the feature branch only.
- Production has not yet received this migration.
- The production migration history remains at the verified baseline until the code is merged.
- After merge, verify migrations \`20261202170000\` and \`20261202173000\` are applied and execute the Owner read RPCs from an Owner AAL1 session plus unauthenticated/non-Owner denial checks. Verify the dispatch claim/finish functions reject non-service-role calls and the Owner create function rejects AAL1.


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

The initial Owner 3.0 deploy exposed a PostgreSQL limitation in the worker claim query: a data-modifying CTE was nested inside a RETURN expression. The forward migration `20261202174600_fix_owner_dispatch_claim_cte.sql` rewrites the operation as one top-level CTE statement, retains the three-attempt abandoned-lease audit, and preserves service-role-only claim access. The web service and both community worker entrypoints were confirmed started on the 3.0 deployment; the hotfix is tracked separately so worker polling can resume once the migration is applied.


## Dispatch claim runtime fix

The production worker smoke test identified a PostgreSQL restriction on the initial claim RPC: its data-modifying CTE was nested under a COALESCE expression. Forward migration 20261202175500_owner_dispatch_claim_cte_fix moves that CTE into a top-level PL/pgSQL statement and stores the result in a local JSONB variable. The Yapper event loop now also isolates dispatch polling failures so queue unavailability cannot interrupt normal provider event polling.
