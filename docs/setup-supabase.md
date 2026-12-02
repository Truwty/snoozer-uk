# Supabase setup and operations

**Production project checked:** 2 December 2026

## Connected production project

| Field | Observed value |
| --- | --- |
| Project name | snoozer-production |
| Project reference | edgptbiwswcdmmxzwhxv |
| Region | eu-west-1 |
| Status | ACTIVE_HEALTHY |
| PostgreSQL | 17.12.0.000 |
| Applied migration records | 215 |
| Latest applied migration | 20261202065726 — status_page_v2_component_registry |

The project reference is the stable identifier. The older display name snoozer-staging is obsolete. Never infer the target project from a familiar name alone; verify the reference and region in the Supabase Dashboard immediately before any hosted action.

## Disposable local stack

Use Node.js 24 and the repository-pinned Supabase CLI:

~~~sh
npm ci
npx --yes supabase@3.1.0 start
cp .env.example .env.local
npx --yes supabase@3.1.0 status
~~~

Set these values in the ignored .env.local:

- NEXT_PUBLIC_SITE_URL=http://localhost:3000
- NEXT_PUBLIC_SUPABASE_URL to the local API URL
- NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to the local publishable key (or CLI anon key)
- SUPABASE_SERVICE_ROLE_KEY to the local secret/service-role key

The local mail catcher is normally available at port 54324. Keep the service-role key server-only. For provider-backed browser tests, set SNOOZER_TEST_LOCAL_SUPABASE=1; the E2E safety guard accepts only a local CLI gateway.

Use db reset only against the disposable local stack.

## Hosted migration procedure

Hosted schema changes are release operations, not local development shortcuts.

1. Confirm the exact project reference and region in the Supabase Dashboard.
2. Confirm a protected, recoverable backup exists.
3. Authenticate the Supabase CLI in an authorised operator environment.
4. Link to the exact intended project:
   
       npx --yes supabase@3.1.0 link --project-ref YOUR_PROJECT_REF

5. Review pending changes without applying them:

       npx --yes supabase@3.1.0 db push --dry-run

6. Read every pending migration. Check its impact on table data, grants, RLS, function ownership, SECURITY DEFINER, search_path, Auth hooks and Storage.
7. Apply only the approved migration set:

       npx --yes supabase@3.1.0 db push

8. Re-read the remote migration registry and verify the resulting schema, grants, policies, bucket privacy and affected product journeys.

Never run db reset against production. Do not edit or re-run an applied migration file; add a new timestamped forward migration for later changes.

## Auth configuration

Use the canonical site origin https://snoozer.uk. Configure only exact redirect URLs actually used by the application, including /auth/callback, /auth/confirm and /reset-password. Add local development URLs only for local testing. Do not leave broad wildcard redirects in the production allow-list.

Retain email confirmation and Secure Email Change. Configure production email delivery and appropriate provider rate limits. Enable leaked-password protection if the production plan supports it; the 2 December security advisor snapshot reports it disabled.

TOTP is optional for ordinary users. Privileged Owner mutations require an active AAL2 session. Test enrollment, challenge, recovery-code use, session revocation and factor removal using disposable accounts before changing hosted Auth settings.

## OAuth providers

### Google and Discord

Configure OAuth client credentials in Supabase Auth provider settings, not in browser variables or the repository. Use the exact Supabase Auth callback displayed by the project and allow Snoozer's server callback on the canonical origin.

Google and Discord sign-in and identity linking are distinct flows. Enable manual identity linking only after reviewing Supabase's current support status. The application must verify that the callback returns to the same initiating Snoozer user; never merge identities solely because email strings match.

Discord Presence identity linking also uses the verified Discord OAuth identity. It is distinct from the community bot's Gateway token.

### Yapper Login

Yapper Login is a separate server-side OAuth 2.0 Authorization Code + PKCE flow, not a Supabase custom OIDC provider.

- Register the exact callback https://snoozer.uk/auth/yapper/callback in the Yapper application.
- Store YAPPER_OAUTH_CLIENT_ID and YAPPER_OAUTH_CLIENT_SECRET as server-only Render secrets.
- The optional YAPPER_OAUTH_REDIRECT_URI must use the same origin as NEXT_PUBLIC_SITE_URL and the exact callback path.
- The application requests the identify scope, validates state and S256 PKCE, exchanges the code server-side and retrieves the Yapper identity.
- Yapper does not supply an email address. A Yapper-only account uses a non-deliverable internal identity address and cannot use email/password recovery until a real email is added through an approved account flow.
- Linking Yapper to an existing Snoozer account requires an authenticated session and follows the account's MFA requirements.

The Yapper community bot uses a separate YAPPER_BOT_TOKEN and server UUID. Do not confuse the OAuth client secret with the bot token.

## Email templates

Use the versioned templates under supabase/templates. Test confirmation, password recovery and email change with disposable local accounts. Ensure link wrapping does not rewrite token hashes or break the expected callback.

## Credentials and boundaries

- Project URL and publishable key may be public.
- Service-role key bypasses RLS and must remain server-only.
- Stripe, Ko-fi, Discord, Yapper, Render and Zoho credentials are server secrets.
- Rotate credentials at the provider, update the runtime secret, redeploy and verify the new integration before revoking the old value.
- Never copy production credentials into .env.local, a test fixture or a public issue.

See [security audit](security-audit.md) for the latest connected database findings.
