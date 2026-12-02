# Cross-platform community notifications

**Reviewed:** 2 December 2026

## Product behaviour

Snoozer community announcements use one canonical record and independent delivery receipts for the website, Discord and Yapper. The Owner centre is at `/owner/announcements`; members see public community updates and their own category preferences at `/account/notifications`.

The three categories and existing provider roles are:

| Category | Website feed | Discord/Yapper role key |
| --- | --- | --- |
| Snoozer Updates | Product releases, public maintenance and service incident updates | `notify_updates` |
| Community Events | Approved event announcements | `notify_events` |
| Giveaways | Giveaway creation and winner announcements | `notify_giveaways` |

The personal account inbox remains separate. Account security, restrictions, billing and other private notices are not community announcements. Marketing-email consent is separate and is not modified by community preferences. Community announcements do not send unsolicited emails or bulk DMs.

## Architecture and database

The canonical data model is in the private `snoozer` schema:

- `community_announcements`: source, category, text, schedule, priority and lifecycle.
- `community_announcement_deliveries`: one provider receipt per announcement/destination, with lease, attempts and provider message reference.
- `community_announcement_reads`: per-account website read receipt.
- `community_notification_preferences`: per-account provider/category selection.
- `community_notification_sync`: queue for explicit linked-account preference changes.

All tables have RLS enabled and direct client grants revoked. Members use narrowly scoped authenticated RPCs. Owner publication, cancellation, retry and history require an authenticated platform Owner session with MFA AAL2. Discord/Yapper delivery and provider preference reconciliation use server-only service-role RPCs.

The delivery model is at-least-once with stable announcement/event identifiers, unique provider receipts, leases, bounded retries and provider-message marker reconciliation. A network timeout after a provider accepted a message cannot be made mathematically exactly-once; unresolved delivery outcomes remain visible in the Owner centre.

## Destinations

The website is a durable feed. Website deliveries are recorded in the database and are displayed to authenticated members who have not disabled the relevant website category.

Discord uses the existing community worker, configured channel resource map and existing `notify_updates`, `notify_events` and `notify_giveaways` roles. Only a role explicitly configured as mentionable is pinged, with a per-message allow-list. Otherwise the announcement is still posted without a ping. The bot does not use `@everyone` or `@here`.

Yapper uses the existing community worker and channel resource map. It posts a normal channel message and records its returned message reference when the provider supplies one. The implementation does not assume undocumented role-mention syntax and does not substitute mass DMs.

## Feature flags and hosting

The feature uses the existing Snoozer Render Node service and existing community workers. It does not require a new paid worker or bot credential.

- `COMMUNITY_ANNOUNCEMENTS_ENABLED=true`
- `DISCORD_COMMUNITY_ANNOUNCEMENTS_ENABLED=true`
- `YAPPER_COMMUNITY_ANNOUNCEMENTS_ENABLED=true`

These flags enable central delivery independently. They do not enable the existing Discord or Yapper bot processes themselves; the corresponding legacy worker configuration, valid provider credentials, resource registry and provider permissions must also be operational.

The website remains available if either community worker fails. Each destination is claimed and completed independently. A failure on one provider cannot block website or other-provider delivery.

## Existing role preference migration

The three existing provider roles are retained. At rollout, service workers query linked Discord/Yapper identities whose category preference has not been recorded, read their current provider role membership, and store that current value as the initial preference. Website controls for external providers remain unavailable until the identity is linked and its existing role selection has been imported.

Only a member-initiated preference change creates a role-reconciliation job. Existing role memberships are not bulk removed. Unlinked members retain their local provider role controls.

## Event sources

- Owner announcements and Discord/Yapper staff announcement commands.
- Render release commits, deduplicated by commit SHA.
- Snoozer maintenance-mode transitions.
- Public Status 2.0 incident publication, public incident updates and public maintenance-window changes.
- Discord scheduled events.
- Discord-native giveaway creation and winner posts, which register their existing Discord message as a completed provider delivery while sending the shared announcement to the website and Yapper.

Internal status updates, private Owner notes, account/billing information and moderation case details are excluded.

## Operational verification

Before declaring the feature live, verify:

1. Supabase migration history and table/function grants.
2. Owner AAL2 access, member feed privacy and preference actions.
3. Discord and Yapper worker health, resource mapping and service-role RPC connectivity.
4. Existing role baselines have been imported for linked accounts.
5. A controlled announcement creates one canonical record and independent delivery receipts.
6. Provider message references are stored and failure/retry states are observable.
7. Old maintenance queue records are drained or retained safely; old independent maintenance triggers no longer create new work.
8. The website remains healthy when either provider is unavailable.

Provider acceptance is not proof that a person received a notification on their device. Discord/Yapper notification preferences, role mentionability and provider availability remain outside Snoozer's control.
