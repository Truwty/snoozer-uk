# Phase 9 — Final accessibility and release-readiness pass

Status: implementation complete; release validation is recorded in the Phase 9 pull request checks  
Working branch: `feature/snoozer-visual-overhaul`

## Scope

Phase 9 closes the final visual-overhaul accessibility gaps found during the cross-phase source audit.

- Restore a visible 2px keyboard focus ring on Discover category links.
- Restore a visible 2px keyboard focus ring on the Help Centre search field.
- Add source regression assertions for both focus contracts.
- Add Playwright keyboard-navigation checks that move focus with Tab and verify the rendered focus ring.
- Bring the design-system status and working-branch metadata up to date.

## Preservation

This phase is presentation and test coverage only. It does not change:

- Server Actions, authentication or MFA enforcement
- Supabase RPCs, RLS policies, triggers or schema definitions
- Stripe checkout, subscriptions, entitlement checks or webhook handling
- Owner permissions, moderation operations or privacy-request workflows
- Profile publication, saved appearance values, Discord presence or account connections

No new database migration is part of Phase 9.

## Supabase release note

The production project is healthy and reports 200 applied migration-history entries. The repository's migration directory also contains 200 files, but the two histories are not fully aligned: 17 shared migration names have different version IDs, and three names exist only in each side. This predates Phase 9 and is not caused by the visual-overhaul branch.

Do not run the local migration directory wholesale against production to resolve this drift. Reconcile the migration history in a separate database-maintenance change after reviewing the SQL and the deployed schema. Since Phase 9 makes no database change, there is nothing new to apply to Supabase for this release.

## Validation

The existing pull-request CI workflow runs dependency and secret audits, ESLint, TypeScript, unit/database tests, a production build and five Playwright shards against disposable Supabase instances. The new Playwright checks are included in that suite. Do not treat test files as evidence of a successful run; use the associated pull-request check results for the release decision.
