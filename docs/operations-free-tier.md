# Snoozer operations and capacity

**Provider state checked:** 2 December 2026

Provider plans, quotas and pricing can change. Use the live Render and Supabase dashboards for current limits; this guide records the state observed during the last review, not a service-level commitment.

## Render services

### Main Snoozer website

- Service name: snoozer-uk-production
- Service ID: srv-dbts6jon74is73en2rjg
- Region/runtime: Frankfurt, Node
- Plan: Free
- Tracks main and auto-deploys commits
- Generated URL: https://snoozer-uk-staging.onrender.com

The generated service slug and URL still contain “staging”, but the Render display name is “snoozer-uk-production”. Check service ID before changing settings.

### Status website

- Service: snoozer-status
- ID: srv-dc4o01ajnfac73aclejg
- Repository: Truwty/snoozer-status
- Region/runtime: Frankfurt, Node
- Plan: Free
- URL: https://snoozer-status.onrender.com

The Status 2.0 web frontend is a separate project and Render service. Its Supabase schema, scheduler, monitoring RPCs and Owner administration live in the Snoozer application's production project.

### Capacity monitoring

Monitor instance hours, sleep/wake behaviour, cold starts, memory/restarts, build duration, bandwidth, outbound requests, deploy failures, 5xx responses and endpoint health.

The repository's keep-awake GitHub Actions workflow pings the main homepage every ten minutes. This is a best-effort wake-up workaround; it is not an always-on guarantee, does not create an uptime SLA and consumes Actions usage. The web process may sleep or restart, taking its optional Discord and Yapper child workers with it.

Both Render services currently report an empty health-check path through the provider API, while the main render.yaml declares /health/live. The application separately checks its internal health endpoint before starting workers. Do not treat this internal check as proof that Render's configured health check is set. See [Render deployment](deploy-render.md).

## Supabase production project

The connected production project checked on 2 December 2026 is:

- Name: snoozer-production
- Reference: edgptbiwswcdmmxzwhxv
- Region: eu-west-1
- Status: ACTIVE_HEALTHY
- PostgreSQL: 17.12.0.000
- Applied migration records: 215

Do not run destructive reset or local-test commands against this project. Verify the project reference and region before any hosted action.

### Scheduled work verified

| Job | Schedule | State |
| --- | --- | --- |
| snoozer-publications-v1 | Every minute | Active |
| snoozer-analytics-cleanup-v1 | Every five minutes | Active |

This confirms that the cron definitions were present and marked active when queried. It does not prove that every individual run completed without error. Check Supabase cron run history, Postgres logs and the affected feature state when diagnosing missed work.

The connected project reported 10 Storage buckets and all 10 were private. Keep private buckets private; do not change bucket visibility to solve an application access issue.

### What to monitor

- Database size, connections, CPU and query latency.
- Auth signup, email delivery and provider rate limits.
- Storage object count, bytes, egress and cleanup queues.
- Postgres/API errors and migration history.
- Cron execution failures, skipped/locked jobs and backlog.
- Stripe/Ko-fi event receipts, reconciliation and billing diagnostics.
- Status probe failures, worker heartbeat and alert outbox health.
- Supabase security and performance advisor changes.

## Capacity response

When a provider limit is approaching:

1. Confirm measured usage, the relevant quota and its reset/billing period.
2. Prioritise sign-in, published profile delivery and account-data access.
3. Apply narrow limits to new high-cost work (such as uploads or signups) only where justified and documented.
4. Do not disable live payments, remove entitlements or delete customer data as a generic capacity response.
5. Restore normal intake only after verifying provider health and the relevant user journeys.

Do not copy old free-tier quota figures into public promises. Render and Supabase plans and allowances can change independently.

## Backups and recovery

Maintain protected database and Storage backups according to the current provider plan. A backup is not a proven recovery control until a restore has been rehearsed in an isolated project.

For every release that changes schema or storage:

- confirm a recent recoverable backup;
- test the full migration chain on disposable local Supabase;
- review forward-fix and rollback compatibility;
- verify Auth, RLS, grants, Storage and affected application flows after restore;
- record restore duration and the data-loss window.

A complete production database-plus-object restore drill was not evidenced in the 2 December review. Treat that exercise as outstanding.

## Related guides

- [Render deployment](deploy-render.md)
- [Supabase setup](setup-supabase.md)
- [Security audit](security-audit.md)
- [Avatar and media cleanup](avatar-cleanup.md)
- [Scheduled publications](scheduled-publications.md)
- [Profile analytics](analytics.md)
