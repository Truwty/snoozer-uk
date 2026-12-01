# Badge system replacement — Phase 6 implementation

**Date:** 1 December 2026  
**Status:** Implemented on the dedicated feature branch  
**Branch:** `feature/badge-system-replacement`  
**Scope:** Generic account inbox notifications for new, restored and revoked achievements.

## 1. Notification delivery

The achievement system now reuses Snoozer's existing private account-notification inbox. The staged migration `20261201170000_achievement_notifications.sql` extends the existing notification-kind constraint with:

- `achievement_awarded`
- `achievement_revoked`

A database trigger on `snoozer.achievement_awards` creates notices for new active awards, revoked awards and awards restored/reissued after revocation. This covers automatic milestones as well as Owner/manual and event awards because delivery is attached to the award ledger rather than one specific application route or Owner audit action.

Legacy rows are not replayed into the inbox, and no historic award notifications are backfilled by the migration.

## 2. Privacy and security

Every message uses generic title/body copy. It does not include the achievement slug or name, Owner reason, revocation reason, actor ID, profile ID or private account details.

The inbox still uses the existing authenticated `public.my_account_notifications()` RPC and `snoozer.privacy_actor()` session/verified-account guard. Mark-as-read remains account-scoped through `public.mark_account_notification_read(uuid)`. Direct access to the private notification table is unchanged.

The existing outbox trigger also queues new account notifications for optional email delivery. The account inbox remains the durable record when Zoho credentials or the dispatcher are not configured. No mail credentials, environment variables or delivery worker settings were changed.

## 3. Inbox experience

The existing `/account/notifications` page now explains that it includes account, moderation and achievement updates. Achievement award and revocation notices include a direct **View achievements** link to `/studio/badges`. The email/in-app message copy stays generic and does not expose the Owner's internal reason.

Existing restriction, reinstatement, Premium, appeal and Guestbook notification kinds remain supported.

## 4. Verification

Added `tests/achievement-notifications.test.ts` to cover:
- notification-kind compatibility with existing notices;
- award-trigger coverage for automatic, Owner and event paths;
- award revocation and restoration transitions;
- absence of private award reasons and identifying fields from notice payloads;
- reuse of the existing optional email outbox;
- authenticated inbox access, mark-as-read action and Studio collection link.

**Execution status:** tests, TypeScript, lint, SQL migration execution and production build have not been run in this work session. The test file is committed but not reported as passing.

## 5. Release boundary

All Phase 6 changes are committed only to `feature/badge-system-replacement`. The new migration is staged in the repository and has **not** been applied to Supabase. No production Supabase data was written, no merge to `main` or pull request was created, and no Render deployment was triggered.
