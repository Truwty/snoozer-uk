# Snoozer security audit

**Review date:** 2 December 2026  
**Repository:** Truwty/snoozer-uk  
**Reviewed main commit:** 36f17642f39a3d6a5911eeb1ce59a14a2d2ed360  
**Connected Supabase project:** snoozer-production (edgptbiwswcdmmxzwhxv)  
**Scope:** current main source and SQL migrations, CI configuration, connected Supabase security/performance advisors and read-only production catalog queries.

## Executive result

The connected database has several useful protections: no direct table grants to anon/authenticated were returned for the public or snoozer application schemas, all 10 Storage buckets are private, and the reviewed SECURITY DEFINER functions have a configured search_path. These are useful controls, not proof that every RPC, endpoint or deployment setting is safe.

The most important known configuration item is that Supabase leaked-password protection is disabled. The advisor also reports SECURITY DEFINER functions executable by API roles; those grants require function-by-function review. No formal independent production penetration test or complete production restore drill was evidenced in this review.

This report is not a certification, legal assessment or guarantee that Snoozer is free from vulnerabilities.

## Evidence and method

- Production Supabase was read through the connected provider on 2 December 2026. Project status was ACTIVE_HEALTHY, region eu-west-1 and PostgreSQL 17.12.0.000.
- The remote migration registry contained 215 records. The latest was 20261202065726, status_page_v2_component_registry.
- The SQL inspection returned zero direct table grants to anon/authenticated in public or snoozer.
- There were 10 Storage buckets; all 10 were private.
- The catalog contained 554 SECURITY DEFINER functions in public/snoozer. All 554 had a configured search_path.
- 19 SECURITY DEFINER functions were executable by anon, 196 by authenticated, and one function had PUBLIC EXECUTE. The PUBLIC-EXECUTE function was snoozer.retire_profile(). The snoozer schema had no USAGE grant to anon or authenticated and USAGE only to service_role. This limits direct schema access, but the function's ACL should still be explicitly reviewed and tightened if the PUBLIC grant is accidental.
- Security advisors reported 184 RLS-enabled tables without policies (INFO), 19 anon-executable SECURITY DEFINER functions (WARN), 196 authenticated-executable SECURITY DEFINER functions (WARN), and leaked-password protection disabled (WARN).
- Performance advisors reported 22 unindexed foreign keys, one table without a primary key and 123 unused indexes (all INFO).

These counts are a dated snapshot. They can change after migrations, role grants or provider updates.

## Findings and actions

### 1. Leaked-password protection is disabled

Supabase Auth's check against known compromised passwords is currently disabled according to the provider advisor. Enable it in Authentication settings if the production plan supports it, then verify the setting and record the date. The application password rules do not replace this provider-side control.

### 2. SECURITY DEFINER grants need explicit review

The advisor flags 19 anon and 196 authenticated callable SECURITY DEFINER functions. This is not proof that each function is exploitable: some are intentionally exposed RPCs with their own validation and authorization. Review each function's:
- intended caller and minimum required EXECUTE role;
- argument validation and ownership derivation;
- fixed search_path and schema-qualified references;
- transaction, lock and replay behaviour;
- output fields and potential personal-data disclosure.

Remove unnecessary grants. Do not revoke required application RPCs in bulk. One PUBLIC-EXECUTE ACL was observed on snoozer.retire_profile(); the containing schema is not USAGE-accessible to anon/authenticated, but the ACL should still be made explicit rather than relying on the schema boundary alone.

### 3. RLS advisor notices require context

The 184 RLS-enabled/no-policy notices are informational. The same read-only query returned no direct table grants to anon/authenticated in the public and snoozer schemas. Do not add broad RLS policies to silence this advisor. Re-check grants and schema USAGE whenever new tables or RPCs are added.

### 4. Storage is private in the checked project

All 10 connected Storage buckets reported public=false. Keep them private. Public media should be exposed through validated publication references or narrow server-controlled routes, not by changing bucket privacy globally.

### 5. Performance notices

The provider reported 22 unindexed foreign keys, one table without a primary key and 123 unused indexes. Investigate query plans, write cost, retention and FK workload before adding or dropping indexes. An index reported unused in a single observation window may still be important for infrequent maintenance or deletion paths.

### 6. Deployment configuration drift

The Render main web service currently reports an empty health-check path although render.yaml specifies /health/live. The separate status service also reports an empty path. Reconcile the provider setting and verify the endpoint. Do not confuse the application's internal worker-startup health check with Render's service health configuration.

## Application controls to preserve

- Supabase Auth identity validation on the server and PKCE OAuth callbacks.
- AAL2 verification for privileged Owner mutations.
- Private application data and server-side ownership checks.
- Private Storage upload paths and validated media processing.
- Bounded request bodies and fixed-origin/provider allow-lists.
- Signed, idempotent Stripe and Ko-fi event handling with provider read-back.
- HMAC-signed Discord Presence ingest and per-profile consent.
- DNS challenge, provider association and safe HTTPS verification for custom domains.
- Full-history secret scanning, dependency auditing, lint, typecheck, database/unit tests and Playwright browser tests in the pull-request pipeline.

These controls are described in more detail in [the threat model](threat-model.md).

## Verification and limitations

The latest main CI aggregate run #1704 succeeded on 2 December, but its security/quality and browser test jobs were skipped by the merged-PR fast path after the associated PR's validate check succeeded. It is not a fresh full-suite result for the reviewed main commit. See [the run](https://github.com/Truwty/snoozer-uk/actions/runs/46828711631) and inspect job outcomes before using it as release evidence.

This review did not:
- run an external penetration test;
- exercise every provider integration using a real end-user account;
- verify all Render or Supabase secrets and feature flags;
- read private Auth provider hook enablement state;
- prove a full production database-plus-Storage restoration;
- verify legal, tax or privacy compliance for every jurisdiction.

## Re-audit triggers

Repeat the relevant checks after changes to Auth configuration, public RPC grants, RLS/Storage, billing, Owner actions, custom domains, external provider workers, production migration deployment or Render service settings. Record exact timestamps and current main commit.
