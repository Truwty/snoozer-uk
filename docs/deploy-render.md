# Render deployment and release procedure

**Provider state checked:** 2 December 2026

## Main website service

| Field | Observed value |
| --- | --- |
| Render service name | snoozer-uk-production |
| Service ID | srv-dbts6jon74is73en2rjg |
| Repository | Truwty/snoozer-uk |
| Branch and deploy trigger | main; commit-based auto-deploy |
| Region/runtime | Frankfurt; Node |
| Plan | Free |
| Render service slug | snoozer-uk-staging |
| Generated URL | https://snoozer-uk-staging.onrender.com |
| Current deployed main commit | 36f17642f39a3d6a5911eeb1ce59a14a2d2ed360 |

The service's display name is production while its generated slug/hostname still says staging. Do not change either identifier based on the other; verify DNS, service references, OAuth redirect URIs and external callers before a rename.

## Separate Status 2.0 service

The Status 2.0 frontend is deployed separately:

- Service: snoozer-status
- ID: srv-dc4o01ajnfac73aclejg
- Repository: Truwty/snoozer-status
- Branch: main
- Region/runtime: Frankfurt; Node
- Plan: Free
- URL: https://snoozer-status.onrender.com
- Latest observed deploy: commit c834bfb117302b61ef535a55fa8821edaf4614f0, live on 2 December 2026.

Status page schema, probes, scheduler, public projections and Owner controls are in the Snoozer application's Supabase migration history. The frontend is not a route served by the main Next.js repository. See the [status repository](https://github.com/Truwty/snoozer-status).

## Blueprint and live configuration drift

The main repository Blueprint is render.yaml. It defines a Node web service, Frankfurt, Free plan, the build command npm ci --include=dev && npm run build && npm prune --omit=dev, start command npm start and health path /health/live.

**Current discrepancy:** the Render API reports an empty healthCheckPath on the main web service, and it also reports an empty path on the status service. The app startup script itself polls the internal /health/live endpoint before starting optional workers. A successful internal startup check is not a substitute for Render's external health-check setting. Reconcile the dashboard and Blueprint only through a separately reviewed provider change; then re-read Render and verify the endpoint.

Do not claim that a main custom domain is independently configured merely because Snoozer.uk is used as the canonical application origin. Verify current Render custom-domain associations before an operation.

## Safe release procedure

1. Create a focused branch from the latest main.
2. Open a pull request and describe source, migration, environment and provider effects.
3. Review security and database changes. Every hosted migration needs a recoverable backup and a reviewed migration order.
4. Require the latest-head aggregate validate check to pass. Inspect its constituent jobs; check whether CI actually ran security/quality and all browser shards or used the merged-PR fast path.
5. Merge only with the repository owner's explicit approval.
6. Allow the configured main auto-deploy to complete; do not trigger a duplicate manual deploy while it is already running.
7. Verify the live deployment's commit SHA, status and health. Exercise the changed public and authenticated journeys.
8. Monitor application logs, Supabase jobs and payment/webhook queues. Prefer forward fixes when old code is incompatible with an additive migration.

This documentation refresh does not authorise a merge, provider-setting change, Supabase mutation or Render deployment.

## Runtime secrets

Add provider credentials only through Render's Environment settings or an approved secret-management route. Keep service-role, Stripe, Discord, Yapper, Zoho and recovery keys out of Git, logs, URLs and browser variables. Migration credentials do not belong in the normal web runtime unless a documented operator command explicitly requires them.

## References

- [Render web services](https://render.com/docs/web-services)
- [Render health checks](https://render.com/docs/health-checks)
- [Render custom domains](https://render.com/docs/custom-domains)
- [Supabase operations](setup-supabase.md)
- [Security posture](security-audit.md)
