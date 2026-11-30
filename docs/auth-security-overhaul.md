# Snoozer authentication and account security refresh

Status: Phase 5 implementation  
Working branch: `feature/snoozer-visual-overhaul`

## Scope

Phase 5 refreshes the shared authentication layout and the visible MFA/security settings across the sign-in and Studio account experiences.

Included:
- Sign in and add-account entry
- Account registration
- Email verification and email-change confirmation
- Forgotten-password and reset-password states
- Login MFA verification using authenticator or single-use recovery codes
- Owner MFA enrolment and verification surface
- Studio authenticator enrolment, recovery-code regeneration and active-session controls
- Connected sign-in provider status and unlink presentation

## Security compatibility

No authentication Server Actions, OAuth callbacks, Supabase client configuration, database migrations, stored user metadata, session cookies, or MFA policy checks were changed in this phase.

The existing flows remain responsible for:
- Validating email and password inputs on the server
- Requiring verified email before account access
- Restricting redirects to safe same-site paths
- Maintaining isolated OAuth/PKCE cookie slots for Discord and Google
- Preserving Yapper login and account linking
- Checking AAL2 before protected account/owner actions
- Treating recovery-code sign-in as AAL1 until a new authenticator is enrolled and verified
- Revoking sessions after password reset
- Preventing unlinking the last usable sign-in identity

The new client classes and CSS provide presentation only. They do not inspect, log, persist, or transmit credentials, MFA tokens or recovery codes.

## Responsive and accessibility treatment

The shared auth experience uses a two-column desktop layout and a single-column small-screen layout. Password and MFA inputs retain their existing autocomplete semantics. Focus states, error/status feedback, reduced-motion handling and narrow-phone breakpoints are included.

The Studio security panel keeps long device labels, provider identities and recovery codes readable without global overflow clipping.

## Files changed

- `src/components/shell.tsx`
- `src/components/auth-form.tsx`
- `src/app/auth/mfa/page.tsx`
- `src/app/forgot-password/page.tsx`
- `src/app/reset-password/page.tsx`
- `src/app/owner/security/page.tsx`
- `src/components/owner-mfa.tsx`
- `src/components/account-security-mfa.tsx`
- `src/components/account-recovery-codes.tsx`
- `src/app/studio/account/page.tsx`
- `src/app/auth-experience.css`
- `src/app/studio/studio-security-refresh.css`
- Root and Studio layout stylesheet imports

## Verification

`tests/auth-security-experience.test.ts` adds source-level regression coverage for the UI-to-Server-Action boundaries, MFA assurance checks, password reset behaviour, provider/session controls and responsive styling.

A full Next build, Vitest run and browser-based checks at desktop, tablet and narrow-phone sizes are still required before release.

## Release constraints

No main-branch merge, Render deployment, Supabase migration or production security operation is part of this phase.
