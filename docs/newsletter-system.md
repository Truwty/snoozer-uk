# Newsletter System 1.0

**Release behaviour:** audience capture and campaign drafting are first-party Snoozer features. One-to-one double-opt-in confirmation messages use the Resend transactional API. Bulk sending remains separately gated and disabled until a dedicated Zoho Campaigns account, sender configuration, webhook secret and explicit production approval are present.

## Product features

- One independent audience per profile. The same signup form appears on the profile homepage and published subpages.
- Visitors do not need Snoozer accounts. Consent is explicit, unticked by default, recorded with the displayed wording and version, and completed with a separate confirmation action.
- Confirmation tokens are random, stored as SHA-256 hashes, single-use and valid for two hours. Opening the link alone does not confirm.
- Studio provides audience branding, subscriber status and search, CSV export, manual opt-out, draft campaigns, templates, block editing, preview and autosave.
- Campaign content accepts a bounded allow-list of heading, paragraph, quote, HTTPS image, HTTPS button, divider and spacer blocks. Raw HTML, CSS and JavaScript are not accepted.
- Profile signup widgets share one audience rather than duplicating subscriber lists across subpages.
- The self-service account archive includes first-party newsletter records. Zoho Campaigns contact copies are separate provider records and need provider-side export/deletion handling.

## Email separation

Resend handles one-to-one transactional signup confirmation messages. Snoozer sends these from `no-reply@snoozer.uk` and sets `support@snoozer.uk` as Reply-To. The API key is server-only and restricted to sending for the verified Snoozer domain.

Creator marketing campaigns use the separate Zoho Campaigns API adapter. Snoozer does not use its support or security inbox for creator bulk mail.

Server-only Campaigns settings:

- `ZOHO_CAMPAIGNS_REGION`
- `ZOHO_CAMPAIGNS_CLIENT_ID`
- `ZOHO_CAMPAIGNS_CLIENT_SECRET`
- `ZOHO_CAMPAIGNS_REFRESH_TOKEN`
- `ZOHO_CAMPAIGNS_TOPIC_ID`
- `ZOHO_CAMPAIGNS_SEND_ENABLED=true`
- `NEWSLETTER_DISPATCH_TOKEN`
- `NEWSLETTER_PROVIDER_WEBHOOK_SECRET`

The GitHub Actions scheduler additionally requires repository variable `NEWSLETTER_DISPATCH_ENABLED=true` and secret `NEWSLETTER_DISPATCH_TOKEN`. The database table `snoozer.newsletter_provider_limits` must separately be set to `sending_enabled=true`.

No Campaigns credentials are assumed to exist in the current production environment. Its database switch is seeded false, its environment flag is false, and the scheduler variable is intentionally not enabled. Do not enable a send gate before a dedicated Campaigns account and sender identity are verified.

## Campaign protection

- PostgreSQL claims due jobs using FOR UPDATE SKIP LOCKED and a four-minute lease.
- A provider campaign key is stored before the provider send call.
- A confirmed send call is marked submitted; a provider completion webhook later records sent.
- If an API call times out or the provider outcome is ambiguous, the job moves to manual review. It is not automatically retried, preventing duplicate sends.
- An expired worker lease also moves to review.
- Unsubscribe, bounce and complaint events are deduplicated by provider event ID and suppress future recipients.
- A provider-wide recipient cap is stored in Supabase and defaults to 2,000 per month with sending disabled. That cap must be checked against the actual provider plan before it is raised.

## Operational checks

Run the complete pull-request CI suite (secret scan, dependency audit, lint, typecheck, unit tests, SQL/integration tests and Playwright). Apply additive database migrations only after CI passes. Verify:

- signup stores pending before the visitor confirms;
- a GET or link scan does not activate consent;
- invalid, expired and replayed tokens fail;
- subscriber and campaign data stays scoped to the profile owner;
- public signup works on the canonical and a verified custom domain;
- account archive includes first-party newsletter records;
- manual opt-out and provider suppression events persist;
- queue rejects campaigns while the database switch is false;
- dispatch and webhook reject absent or incorrect secrets;
- controlled test sends work only after a dedicated Zoho Campaigns account and verified sender have been configured.

A green build or provider API acceptance does not prove inbox delivery. Do not change Stripe subscription products, prices, checkout, billing webhooks or customer entitlements as part of this feature.
