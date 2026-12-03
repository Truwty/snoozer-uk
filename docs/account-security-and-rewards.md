# Account security, achievements and gift links

**Reviewed:** 2 December 2026

## Sign-in and identity

Snoozer supports email/password, Google, Discord and Yapper Login. Each provider has a distinct configuration and callback.

- Email/password uses verified Supabase Auth sessions and email confirmation.
- Google and Discord use Supabase Auth OAuth. Linking an identity to an existing Snoozer account is a separate authenticated operation; the callback must remain bound to the same initiating Snoozer user.
- Yapper Login uses a separate server-side OAuth 2.0 Authorization Code + PKCE integration. It is not a Supabase OIDC provider. Yapper does not supply an email address; a Yapper-only account therefore uses a non-deliverable internal address and cannot recover via email/password until a real email is added through an approved account flow.
- Discord Presence linking is separate from Discord community bot credentials.
- Yapper Login OAuth credentials are separate from the Yapper community bot token.

See [Supabase setup](setup-supabase.md) and [Google sign-in setup](google-oauth-setup.md) for provider configuration. Do not link accounts based only on an unverified matching email.

## Multi-account and session security

Studio → Account Settings contains linked identity and session controls. Users can revoke an eligible other session after ownership checks. Revoking a refresh session does not invalidate an already issued access JWT before it expires; protected application/database operations also validate the relevant session state.

## Authenticator MFA and recovery

TOTP MFA is opt-in for ordinary accounts. After a verified factor is enrolled, the application requires the stronger AAL2 session for protected operations. The shared database identity guard also checks the current Auth session.

A user who completes AAL2 verification can generate ten one-time recovery codes. Only SHA-256 hashes are stored. A code is consumed atomically when used. The codes are shown once; keep them somewhere private. A recovery code restores sign-in only and does not replace an enrolled authenticator.

Owner mutations have stricter requirements: the Owner identity must be authorised in the Owner registry and the active session must meet AAL2. Hiding an action in the browser is never an authorization control.

## Account security operational checks

- Keep email confirmation and Secure Email Change enabled.
- Use strong unique passwords and enable Supabase leaked-password protection if the production plan supports it; the connected advisor reported it disabled on 2 December 2026.
- Keep OAuth client secrets, service-role keys, bot tokens and recovery secrets server-side.
- Verify redirect URLs exactly; do not use broad wildcards.
- Test MFA enrolment, recovery-code use, identity linking and session revocation with disposable accounts.

## Achievement programme

The legacy user-created badge renderer has been retired. The replacement achievement programme separates earned/official recognition from optional cosmetic collectibles.

- Published profiles can show the replacement public achievement marks.
- Studio → Achievements (/studio/badges) shows account/profile achievements, criteria and progress.
- Automatic milestones are derived from verified Snoozer activity and are not manually claimable.
- Owner Control Centre → Recognition → Achievements (/owner/achievements) supports privileged manual/event awards and revocations. Sensitive changes are AAL2-protected and audited with a reason.
- Generic notices appear in the account inbox at /account/notifications. They do not reveal private award reasons or moderation details.
- Official, Staff, Owner, Verified, contribution and measured achievements are not for sale.
- The Studio cosmetic storefront at /studio/shop uses a verified-account guard and shows the seeded catalogue and approved GBP prices independently from its purchase gate. Six current collectible Price/Product mappings have been checked against the LIVE Stripe account; the other candidates remain unavailable until they have a verified Price mapping and are listed.
- The 17 additional draft cosmetics comprise four static frames, two animated frames, four backgrounds, four name effects and three profile effects. They are visible as coming soon, have no live Stripe Price mapping and remain unlisted. Animated treatments respect reduced-motion preferences.
- Studio → Profile Cosmetics (/studio/cosmetics) lets an account equip the six existing cosmetic collectibles on profiles it owns. Ownership remains in the existing account-level achievement award ledger; equipment is a separate per-profile record and is only rendered publicly for a published, publicly readable profile while its ownership award remains active.
- Owner → Achievements → Cosmetic Shop (/owner/achievements/shop) retains AAL2-protected Price mapping, listing and tax/legal policy controls. The Owner Financial Centre now reports cosmetic sales by item separately from subscription MRR, with active gross, verified purchase counts and refund/dispute/fraud-hold counts. Active gross is not net payout, profit or tax-adjusted revenue.
- The live Checkout path remains subject to the dedicated server-side flags, verified Stripe account/webhook configuration and purchase-confirmation email readiness. Do not claim purchases are currently available unless the Owner shop page confirms the server configuration is ready. Additional frame/background/name/profile-effect product lines are not priced or activated in this release; they need a reviewed Price and tax treatment before being listed.

Legacy award records remain private for historical/audit compatibility. They are not automatically translated into the replacement catalogue.

## One-time Premium gift links

Owner Control Centre → Gift links issues time-limited, single-use Plus, Pro or Studio entitlements. Raw claim tokens are returned once; only a SHA-256 token hash is stored. A link may be revoked before it is claimed. Claiming requires a verified Snoozer account.

Gift tokens travel in the URL fragment, are moved into tab session storage and removed from the address bar before submission. Never put a gift token in a query string, support ticket, log or document.

Stripe-paid sandbox gifts are separate test-mode functionality and must never grant production entitlements.

## Privacy and account removal

Self-service account snapshots, archives, media export and billing summaries have explicitly limited scope. A snapshot is not necessarily a complete statutory data export. Reviewed privacy fulfilment and restricted erasure require separate identity, processor, billing, storage, legal-retention and evidence checks. See [privacy fulfilment](owner20-privacy-fulfilment.md) and [the erasure runbook](owner20-safe-erasure.md).

- Verified Stripe dispute recovery is supported: a merchant-won live dispute reinstates only the exact purchase-linked cosmetic award after the current Stripe Dispute and Charge/PaymentIntent are re-read and the charge has no refund. Unrelated manual revocations and newer purchases remain untouched; the resolution stays in the hold audit row.
