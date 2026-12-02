# Snoozer Status 2.0 integration

**Reviewed against main and production:** 2 December 2026

This repository owns the Status 2.0 database model, scheduled probes, restricted health RPCs and Owner controls. The public Status 2.0 frontend is a separate repository and Render service: [Truwty/snoozer-status](https://github.com/Truwty/snoozer-status). Do not assume the frontend is a route served by this Next.js application.

## Deployment boundary

- Application/data repository: Truwty/snoozer-uk.
- Frontend repository: Truwty/snoozer-status.
- Render frontend service: snoozer-status (srv-dc4o01ajnfac73aclejg), Frankfurt, Node, Free plan.
- Observed Render URL: https://snoozer-status.onrender.com.
- Production database: snoozer-production (edgptbiwswcdmmxzwhxv), eu-west-1.
- Status database migrations: 20261202065000 through 20261202065600.

The Render custom-domain mapping was not inspected as part of this review. The internal probe function only accepts the configured HTTPS endpoint https://status.snoozer.uk/api/internal/probe; verify the actual provider domain association separately before changing it.

## Database model

The Status 2.0 migrations create and seed the public status data model:

- status_components: monitored components, grouping, display order, schedule interval, enablement and public visibility.
- status_probe_results: bounded component observations including state, check time, latency, HTTP status, error code and probe source.
- status_uptime_rollups: hourly uptime and latency aggregates.
- status_incidents, status_incident_components and status_incident_updates: incident lifecycle and component relationships.
- status_maintenance_windows and status_maintenance_components: scheduled maintenance and component scope.
- status_admin_audit: Owner change history.

The migration chain also adds restricted status RPCs for the database readiness check and community-worker health. The Status 2.0 seed includes Billing and Discord community components. The duplicate legacy Discord component ID is disabled/hidden; the community component is the canonical Discord presence worker entry.

## Owner controls

The main application exposes Owner → Status at /owner/status. It reads the component registry, recent probes, incidents, maintenance windows and audit history.

Mutations include:
- enable or disable a monitored component;
- create and update incidents;
- create and update maintenance windows.

Owner actions require an authorised Owner session and current MFA AAL2. The server checks the Auth assurance level before calling the RPC. Database functions independently verify the JWT AAL2 claim and the platform Owner identity, validate input and write an audit record. Hiding an Owner control in the UI is not an authorization boundary.

Incident severity is minor, major or critical. Incident states are investigating, identified, monitoring and resolved. Maintenance inputs are interpreted in Europe/London time and stored as instants. Check the current Owner page and migration constraints before running manual SQL.

## Scheduled monitoring

The production cron registry was queried on 2 December 2026. These four jobs were present and marked active:

| Job | Schedule | Purpose |
| --- | --- | --- |
| snoozer-status-v2-five-minute-probe | Every 5 minutes | Calls the private Status 2.0 probe endpoint |
| snoozer-status-v2-hourly-rollup | 12 minutes past every hour | Builds uptime and latency rollups |
| snoozer-status-v2-maintenance-state | Every 5 minutes | Refreshes maintenance state |
| snoozer-status-v2-daily-retention | 03:25 UTC daily | Applies bounded history retention |

The probe URL and bearer token are stored as separate Supabase Vault secrets:
- snoozer_status_probe_url
- snoozer_status_probe_secret

Both secret names were present during the read-only audit. Their values were not read or printed. The SQL function validates the exact HTTPS probe endpoint and requires a secret of at least 40 characters. It sends the probe with pg_net and uses a 20-second request timeout. The scheduler is conditional on the required Supabase extensions being available.

An active cron row proves that the schedule exists; it does not prove the latest job execution succeeded or that the external endpoint responded correctly. Check cron run history, net request responses, probe-result rows and frontend status before declaring the monitoring chain healthy.

## Internal health endpoints

- GET /health/live is a liveness endpoint. It returns status=live without checking the database or Storage.
- GET /health/ready checks the public username-availability RPC and confirms the required private Storage buckets exist and remain private. It returns 200 when ready and 503 when unavailable; provider errors are not exposed.
- GET /health/community is consumed by the status probe and reflects the Discord worker's connected/guild-ready state and a heartbeat newer than 90 seconds.

Do not use liveness as a substitute for readiness. Do not expose internal bearer tokens or provider error details to public responses.

## Operational rules

1. Do not run destructive database resets against the production project.
2. Do not edit applied Status 2.0 migrations. Add forward migrations for schema or seed changes.
3. Preserve Owner AAL2 checks and audit writes for every administrative mutation.
4. Keep the probe endpoint and bearer token in Vault; never put them in source, cron command text or logs.
5. Diagnose cron failures from job history and probe results before manually changing component state.
6. Treat the separate Render frontend deployment and the Supabase monitoring backend as two parts of the same service.
7. Recheck the live Render service, custom domain, Vault secret presence, cron jobs and latest probe before any release claim.

## Primary implementation

- Owner controls: src/app/owner/status/page.tsx and src/app/owner/status/actions.ts.
- Liveness/readiness: src/app/health/live/route.ts and src/app/health/ready/route.ts.
- Readiness contract: src/lib/health/readiness.ts.
- Provider status summary: src/lib/owner/provider-status.ts.
- Migrations: supabase/migrations/20261202065000_status_page_v2_core.sql through supabase/migrations/20261202065600_status_page_v2_component_registry.sql.
- Frontend: [Truwty/snoozer-status](https://github.com/Truwty/snoozer-status).
