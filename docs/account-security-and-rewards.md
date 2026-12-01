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

The legacy badge renderer and user-created badge system have been retired. The replacement is a measured achievement programme with original vector artwork, public profile marks, a creator collection and privileged Owner controls.

- Public profiles use the new achievement projection; the old legacy badge payload and artwork are not restored.
- Studio → Achievements (`/studio/badges`) shows account and selected-profile achievements, current progress, criteria, rarity and verified-account holder percentages.
- Owner Control Centre → Recognition → Achievements (`/owner/achievements`) allows AAL2-protected Owner award and revocation of manual/event achievements. Every grant or revocation requires a reason and is audited.
- The account inbox at `/account/notifications` receives generic notices for automatic awards, manual/event grants, restorations and revocations. The notice does not include the private award reason or moderation details. The existing optional email outbox can deliver the same generic message when separately configured.
- Automatic milestones are evaluated from Snoozer profile, analytics, activity, identity, referral and entitlement facts. They are not user-claimable.
- Cosmetic collectibles have a separate one-time GBP storefront at `/studio/shop`; Owner Control Centre → Recognition → Badge shop (`/owner/achievements/shop`) configures their Stripe mapping and listing. Only catalogue entries explicitly marked as cosmetic shop items can be priced or listed. Owner, Staff, Verified, contribution, event and measured achievements remain non-purchasable.
- The shop checks a live Stripe Product and one-time Price, requires an exact Product metadata mapping to the cosmetic slug, and grants the account award only after a signed live webhook verifies a paid Checkout session, PaymentIntent and single line item. Refund, dispute and fraud events place the purchase on hold and revoke its cosmetic award.
- Checkout remains disabled by default. Owner tax/legal review, an approved live Price, a listed item, the database shop policy and separate server-only release flags must all be enabled. No live cosmetic Price has been configured as part of this branch work; the Phase 7 migration is staged, not applied.
- Existing official legacy award rows and catalogue definitions remain privately archived. They are not automatically converted into replacement achievements; mapping or exclusion must be an explicit decision.
- The forward Supabase migrations required by the implemented phases are staged on the feature branch for later review. They have not been applied to production as part of the branch work.
