# Snoozer support and utility page refresh

Status: Phase 8 implementation  
Working branch: `feature/snoozer-visual-overhaul`

## Scope

Phase 8 brings the remaining support, account utility and service-state routes into the shared visual system.

Included:
- Help Centre header alignment with the shared public navigation
- Consistent shared public header/footer frame for account data requests and account notices
- Consistent frame for signed-in and independent appeals
- Consistent frame for profile and Guestbook reports
- Consistent frame for Premium gift claiming
- Consistent frame for maintenance notices
- Shared utility page widths, form controls, feedback messages and mobile action layouts

## Behaviour and security compatibility

The existing authentication and server-side operations remain unchanged:
- Account data and notice routes still require a verified signed-in user.
- Data export/download links and request form actions are retained.
- Account notices still use the owner-authored notice records and existing mark-as-read action.
- Regular appeals still submit through the original case ownership and session checks.
- Independent appeals retain Zoho-readiness checks, email verification, expiry and single-use token handling.
- Profile and Guestbook reports retain username/entry validation, categories, length limits and their existing server actions.
- Gift claiming continues to use the existing GiftClaimForm component.
- Maintenance still offers sign-in and appeals routes without changing the middleware or bypass rules.

No Server Action, Supabase RPC, database migration, Stripe operation or production data operation is part of this phase.

## Help Centre navigation correction

The Help Centre previously included legacy responsive selectors for the old two-row header. Those rules competed with the newer hamburger navigation. The Help root now participates in the shared responsive header selectors, and the old header overrides were removed from Help CSS.

## Regression coverage

- `tests/support-utility-experience.test.ts` checks shared frame usage, session guards, original action wiring, independent appeal token safeguards, report handling, Help navigation styles and responsive utility CSS.
- `e2e/support-utility-pages.spec.ts` checks eight public support/utility routes at 320px, 375px, 768px and 1440px, plus Escape/focus behaviour on Help and independent appeal pages.

The new tests have been added but not executed. A full Next build, test suite and browser run remain release requirements.

## Release constraints

No pull request, main-branch merge, Render deployment, database migration or production-side account action was initiated.
