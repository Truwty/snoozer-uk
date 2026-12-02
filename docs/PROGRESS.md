# Snoozer.uk — release and engineering status

**Last reviewed:** 2 December 2026  
**Default branch:** main  
**Reviewed main commit:** 36f17642f39a3d6a5911eeb1ce59a14a2d2ed360

## Live platform state

| System | Provider state checked 2 December 2026 |
| --- | --- |
| Main website | Render service name snoozer-uk-production; service ID srv-dbts6jon74is73en2rjg; Frankfurt; Node; Free plan; tracks main; auto-deploy on commits |
| Main website URL | https://snoozer-uk-staging.onrender.com; the Render slug remains snoozer-uk-staging even though the service's display name is production |
| Status page | Separate Render service snoozer-status; service ID srv-dc4o01ajnfac73aclejg; Frankfurt; Free plan; tracks main; repository Truwty/snoozer-status; https://snoozer-status.onrender.com |
| Supabase | Project name snoozer-production; ref edgptbiwswcdmmxzwhxv; eu-west-1; ACTIVE_HEALTHY; PostgreSQL 17.12.0.000 |
| Database migrations | 215 migration records in the connected production history; latest applied version 20261202065726, status_page_v2_component_registry |
| Publications scheduler | snoozer-publications-v1 active, every minute |
| Analytics cleanup | snoozer-analytics-cleanup-v1 active, every five minutes |

The Render main web service's configured healthCheckPath currently reads as empty in the provider API, while render.yaml specifies /health/live. This is real configuration drift; do not describe the dashboard health check as configured until it is reconciled and re-read.

The Status page has its own code repository and Render service. The Snoozer application repository contains the Supabase status-page schema and Owner-facing controls. Do not confuse the separate frontend service with the main profile application.

## Latest main release

- Main points to 36f17642f39a3d6a5911eeb1ce59a14a2d2ed360.
- The main Render deployment for that commit is live. The provider reported the deployment completed at 06:59:19 UTC on 2 December 2026.
- The separate status service's latest observed deployment is live on commit c834bfb117302b61ef535a55fa8821edaf4614f0, completed at 08:14:24 UTC on 2 December 2026.
- Main CI run #1704 completed successfully. The workflow's prepare/validate jobs passed, but security/quality and the five browser shards were skipped by its merged-PR fast path because the associated pull request had already passed the aggregate validate check. Do not cite run #1704 as a fresh full test-suite run.
- Every documentation change in a new pull request must pass its own applicable latest-head checks.

[Main CI run #1704](https://github.com/Truwty/snoozer-uk/actions/runs/46828711631)

## Product boundary

Snoozer sells its own Plus, Pro and Studio subscriptions. The operator has confirmed that live subscriptions and payments work. General product, documentation and optimisation work must not disable Checkout, change the six approved LIVE GBP prices, replace Stripe credentials/webhooks, or alter customer entitlements. Handle billing changes as a dedicated, explicitly approved and tested change.

The creator marketplace, seller onboarding, creator memberships and Stripe Connect are retired. Historical sandbox tables and migrations remain for audit; they are not active products.

The replacement achievement programme is in the main code and production migration history. Its cosmetic shop code is implemented, but the live Studio shop currently reports that no cosmetics are listed. Do not claim there is an available paid cosmetic until a current approved offer is present and the server-side live Checkout gates have been verified.

The Discord Presence worker, Discord community bot and Yapper community bot are present in main. Yapper Login OAuth is a separate website integration. During this audit, the Render feature flags, bot credentials and provider-side permissions for these worker modes were not inspected; their presence in source does not prove that any particular worker is currently connected or operational. The separate setup guides describe supported configuration and acceptance checks.

## Security and operations requiring action

The connected Supabase security snapshot on 2 December reports:

1. Leaked-password protection is disabled. Enable it in Supabase Auth settings if the production plan supports it, then verify the setting.
2. Security advisors flag 19 SECURITY DEFINER functions executable by anon and 196 executable by authenticated. The SQL review found 554 SECURITY DEFINER functions across public/snoozer; all had a configured search_path. Review each exposed function's intended role, argument checks and internal authorization before altering grants.
3. One function, snoozer.retire_profile(), has an explicit/default PUBLIC EXECUTE ACL. The snoozer schema has no USAGE grant to anon or authenticated, so this finding alone does not establish PostgREST reachability; keep the schema privilege boundary and confirm the function grant is intentional.
4. The advisor reports 184 RLS-enabled tables without policies. The read-only grant query returned no direct table grants to anon/authenticated in public or snoozer. Do not add broad RLS policies merely to silence the informational notice.
5. Performance advice includes 22 unindexed foreign keys, one table without a primary key and 123 unused indexes. Treat these as workload-specific review items, not automatic index-removal instructions.
6. Render's configured health-check path needs reconciliation with render.yaml.
7. A production restore drill and a formal independent penetration test were not evidenced in this review.

A clean CI run or a source review is not a penetration test and does not guarantee that no vulnerability exists.

## Current working tree and release boundary

This status describes main and the provider state checked on 2 December. It is not a promise that unmerged branches are deployed. The documentation refresh is being prepared on its own docs branch. No production Supabase migration, Render setting change or application deployment is part of that documentation work.

## Source of truth

- [Documentation index](README.md)
- [Feature ledger](feature-ledger.md)
- [Security audit](security-audit.md) and [threat model](threat-model.md)
- [Render release procedure](deploy-render.md)
- [Supabase operations](setup-supabase.md)
- [LIVE subscription safeguards](premium-live-launch.md)
