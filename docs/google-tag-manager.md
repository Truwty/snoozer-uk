# Google Tag Manager

**Container:** `GTM-TXJN3PVD`  
**Website:** `https://snoozer.uk`  
**Integration:** Root Next.js layout via `GoogleTagManagerConsent`
**Host scope:** `snoozer.uk` only; creator-owned custom domains and Render preview/staging hostnames are excluded.

## Loading and consent

The Google Tag Manager script is not emitted by the server and is not requested on a fresh visit. It is loaded in the browser only on Snoozer's own `snoozer.uk` host, and only after the visitor actively accepts optional analytics. User-owned creator custom domains and non-production Render hostnames never load this container, so the Snoozer privacy link and consent preference stay on the canonical Snoozer site.

The preference is stored in local storage under `snoozer-google-analytics-consent-v1`. The privacy controls are available from the Privacy Policy page. A visitor can reject analytics or change a previous choice there.

When the container is loaded, the data layer receives a default consent state before the GTM start event. Analytics storage is then granted because the visitor opted in. These permissions always remain denied:

- `ad_storage`
- `ad_user_data`
- `ad_personalization`

Do Not Track and Global Privacy Control signals keep Google tags disabled, even if a prior opt-in is stored. Withdrawing consent sends an analytics-denied consent update, removes recognised first-party Google Analytics cookies where possible and reloads the page so the container is no longer loaded.

The standard `<noscript>` iframe is intentionally omitted. It would load the container without the client-side preference check and defeat the consent gate. The consented script receives the response CSP nonce so Google Tag Manager can propagate it to scripts that the container injects.

## Content Security Policy

The root proxy enforces a nonce-based Content Security Policy. Its policy permits the GTM script host and Google Analytics measurement endpoints after consent. It does not add `unsafe-inline`, `unsafe-eval`, Google Ads hosts, DoubleClick hosts, or the broad Google domains that Google identifies as advertising-feature endpoints. The dynamically inserted GTM script inherits the per-response nonce so GTM can propagate it to its injected scripts. Google documents the required CSP directives and nonce propagation in its [Tag Manager CSP guide](https://developers.google.com/tag-platform/security/guides/csp).

## Google Tag Manager workspace requirements

The container ID alone does not define what tracking occurs. Tags and triggers configured in the Google Tag Manager workspace determine what the container loads.

Before publishing or adding any tag:

1. Keep this container limited to the disclosed analytics purpose.
2. Do not add advertising, remarketing, conversion, user-data or personalisation tags without a separate reviewed consent category and an updated privacy notice.
3. Set each analytics tag's required consent to `analytics_storage`.
4. Do not use Custom HTML tags to bypass the consent requirements.
5. Do not collect email addresses, usernames, profile content, payment data, authentication details or other directly identifying/private information in Google Analytics.
6. Do not add user identifiers or cross-profile identity stitching.
7. Preview the container using Google Tag Assistant before publishing.
8. Verify that no GTM network request occurs before opt-in, and that rejecting or withdrawing consent prevents subsequent loads.

The privacy notice must be reviewed whenever the tag inventory or purposes change.

## Verification

- Fresh storage: no GTM script or request is present.
- Accept: consent defaults are queued first, analytics consent is granted, advertising consent remains denied, then the container loads once.
- Reject: the container does not load.
- Reload after accept: the saved choice restores and the container loads once.
- Withdraw: analytics consent is denied, recognised Google Analytics cookies are cleared where accessible, and the page reloads without loading the container.
- Do Not Track / Global Privacy Control: the container remains blocked.
- Storage errors: Snoozer fails closed and does not load the container.

The GTM script is a third-party dependency and can be blocked by browser extensions, network policy or content-security settings. Snoozer's core functionality must never depend on it.
