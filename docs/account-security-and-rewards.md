# Account security, gift links and official badges

## Account security

Studio → Account Settings includes Google sign-in identity linking, verified email change, TOTP authenticator enrolment/challenges, ten one-time recovery codes and per-device session management. Email/password and Discord OAuth sign-in use server-side Supabase sessions; Google/Discord account linking is separately verified on callback. Password reset remains on the established recovery path.

Supabase's default secure email-change policy can send confirmations to both the old and new inboxes. Keep **Secure email change** enabled. For hosted projects, set Authentication → Email Templates → Change email address to:

```html
<h1>Confirm your new Snoozer email address</h1>
<p>You requested to update your Snoozer account email to {{ .NewEmail }}.</p>
<p><a href="{{ .RedirectTo }}&amp;token_hash={{ .TokenHash }}">Confirm email change</a></p>
```

The email change redirect already includes `?type=email_change`, so the token hash is appended with `&`. The local CLI template is `supabase/templates/email_change.html`.

TOTP is opt-in. When a verified factor is enrolled, sign-in requires AAL2 and the shared `snoozer.verified_user()` database guard also rejects AAL1 RPC calls. Owner writes additionally require an active AAL2 session. Users can generate ten one-time recovery codes after completing AAL2 verification; only SHA-256 hashes are stored in the database, and a code is consumed atomically when used. Save the displayed codes somewhere private because they are shown only when generated.

Session revocation deletes the selected Auth session after checking ownership and preventing self-revocation of the current session. The refresh token is revoked immediately; an already issued access JWT remains valid until expiry. Snoozer's protected RPCs also validate the JWT session ID against `auth.sessions`.

References: [Supabase TOTP MFA](https://supabase.com/docs/guides/auth/auth-mfa/totp), [sessions](https://supabase.com/docs/guides/auth/sessions), [email templates](https://supabase.com/docs/guides/auth/auth-email-templates).

## One-time Premium gift links

Owner Control Centre → Gift links creates Plus, Pro or Studio entitlements. Links are single-use, expire, store a SHA-256 token hash only, and record an audit reason. The raw token is returned once. Owner and recipient foreign keys use deletion-safe semantics: deleting either account does not unblock a claimed token or erase the audit trail. Owners can revoke an unclaimed link.

Claim tokens travel in the `/gift` URL fragment, are moved into tab session storage and removed from the address bar before the claim POST. They are never placed in query strings. Claiming requires a verified Snoozer account.

Existing Stripe gift-code and paid-gift processes remain separate and unchanged.

## Badge system replacement

The legacy badge presentation is retired while the replacement achievement and collectible programme is built.

- Public profiles no longer receive the legacy badge payload.
- The old Studio badge manager and Owner badge entry are unavailable.
- The user-created badge feature is being removed, including its editing controls, artwork route, private media bucket and plan quota.
- Existing official award rows and legacy catalogue definitions are retained privately as migration source data. They are not currently displayed or issued; the replacement work must explicitly map or exclude them.
- A future shop may offer approved cosmetic collectibles. Owner, Staff, Verified, Founder, trust, contribution and earned performance achievements are not purchasable.
- Production database changes are not applied as part of the branch work. The forward migration is staged for later review and release.
