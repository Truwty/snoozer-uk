# Snoozer engineering hand-off

**Last updated:** 29 November 2026

Read [PROGRESS.md](PROGRESS.md) for the current release state and [the documentation index](README.md) for maintained guides.

## Active branch

`feat/yapper-community-integration`, based on the reviewed Snoozer `main` commit.

## Work in this branch

- Add the Yapper REST API client and integrated polling worker alongside the existing Discord worker.
- Mirror the Snoozer structure with eight categories, 42 channels and 18 mapped roles (created manually in Yapper).
- Add the Join Yapper website CTA, maintenance and release announcements, DMs/support tickets, moderation, appeals, suggestions, voting and event posting.
- Apply and version the Yapper Supabase persistence and maintenance/event idempotency migrations.
- Add tests and the full Yapper operator guide.

## Release boundary

Do not merge this branch to `main`, change the Render service's branch, or trigger a Render deployment without an explicit owner instruction. The main Render service follows `main` with automatic deployment enabled; a future main-branch commit can therefore deploy automatically.

The operator has confirmed live payments and subscriptions work. Preserve all LIVE Stripe settings and entitlements unless the owner gives a specific billing instruction.

## Before closing the work

1. Open or update the PR from this branch.
2. Wait for the full latest-head CI result, including the new Git-history scan and all browser shards.
3. Resolve any secret scan, dependency, lint, type, database, build or browser failures.
4. Verify the GitHub branch protection configuration in repository settings.
5. Ask the owner to handle Supabase leaked-password protection and Render health-check drift.
6. Report the exact PR/CI state and remaining actions. Do not merge or deploy on the owner's behalf.


## Yapper integration hand-off

The Yapper implementation lives in `workers/yapper-bot/` and shares the existing Render Node service. The production Supabase schema migration is recorded as `20261129084342_yapper_community_bot`; its tables are private and RLS-enabled, with RPC execution restricted to `service_role`.

Before enabling the worker:
1. Rotate the bot token that was previously posted in chat. Use only the new token as a Render secret.
2. Create the 18 community roles and a separate `Snoozer Bot` role in Yapper; assign the bot that role.
3. Grant the bot the channel, role, message and moderation permissions required by its enabled commands.
4. Set `YAPPER_BOT_ENABLED=true`, `YAPPER_BOT_TOKEN`, and `YAPPER_SERVER_ID` on the existing Render service. Reuse the existing Supabase URL and service-role key; never copy them into browser variables.
5. Once the website service restarts, run `/snoozer-setup` in Yapper as a member with the Snoozer Admin role. It creates missing Snoozer categories/channels, repairs known ones, and deliberately preserves unrelated channels.

Yapper's API does not provide role creation/configuration, direct per-user private ticket channels, server boost events or voice-state events. Those are documented limitations, not missing code. No Yapper OAuth/login is present.
