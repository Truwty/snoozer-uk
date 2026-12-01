# Badge system replacement — Phase 5 implementation

**Date:** 1 December 2026  
**Status:** Implemented on the dedicated feature branch  
**Branch:** `feature/badge-system-replacement`  
**Scope:** Privileged Owner interface for manual and event achievement awards and revocations.

## 1. Owner console

The retired `/owner/badges` route remains retired. The Owner navigation now includes a separate **Recognition → Achievements** destination at `/owner/achievements`.

The page reuses the existing Owner-only account search and detail RPCs. Owners can find accounts by email, username or account UID, review the selected account's verification state and profiles, and inspect the private award history. The page does not expose these controls to Creator Studio.

## 2. Manual and event award management

The page presents only enabled catalogue entries whose award mode is `manual` or `event`. Account-scoped awards target the account; profile-scoped awards require the Owner to select one of that account's profiles. Each award requires a reason between 8 and 500 characters.

The history shows the award source, scope, award time, original reason, public projection state and any revocation record. The page offers revocation only for active Owner/event-source awards. Automatic milestones remain engine-owned, and future cosmetic/shop candidates are not available through this interface.

## 3. Database security

The staged migration `20261201150000_owner_achievement_admin.sql` adds `public.owner_get_achievement_admin_data(uuid)`. It calls `snoozer.admin_actor(true)`, requires a verified target account, and returns a bounded projection of the enabled manual/event catalogue plus up to 500 of that account's manual/event award records. It returns no global user search results or account identity details.

The RPC is executable only by authenticated callers; its Owner registry and AAL2 checks are enforced inside the security-definer function. No grants were added to the private achievement tables, and no direct browser-role table access or new RLS policy was introduced.

Award and revoke submissions use the existing `public.owner_award_achievement` and `public.owner_revoke_achievement` RPCs from Phase 2. Server actions validate UUIDs, slugs and reason length, pre-check the Owner session's AAL2 level, and then rely on the database functions to repeat the privilege/assurance check and write the audit event. The award ledger is not written directly by the application.

## 4. Verification

Added `tests/achievement-owner-admin.test.ts` to cover:
- Owner navigation and the server-side Owner gate;
- use of the existing paginated account search and account detail RPCs;
- bounded and verified-account-only read projection;
- AAL2 checks on reads and mutations;
- validated reasons and delegation to audited database award/revoke RPCs;
- exclusion of automatic milestones and cosmetic purchases from the manual Owner UI;
- continued absence of Owner claim/revoke actions in Studio.

**Execution status:** tests, TypeScript, lint and production build have not been run in this work session. The test file is committed but not reported as passing.

## 5. Release boundary

All Phase 5 changes are committed only to `feature/badge-system-replacement`. The migration is staged in the repository and has **not** been applied to any Supabase environment. No production Supabase writes, merge to `main`, pull request or Render deployment were performed.
