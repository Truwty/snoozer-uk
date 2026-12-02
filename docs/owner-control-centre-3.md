# Owner Control Centre 3.0

**Status:** In implementation  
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

The current production database already contains the cross-platform community data structures and the recorded migration history shows the community notification migration is applied. The first Owner 3.0 implementation therefore reuses existing tables and RPCs for its new operational read models; it does not introduce duplicate ticket, bot, announcement or identity tables.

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
